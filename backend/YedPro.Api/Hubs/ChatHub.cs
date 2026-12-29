using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.SignalR;
using YedPro.Application.Messaging;
using YedPro.Application.Messaging.Commands;
using YedPro.Application.Messaging.Queries;

namespace YedPro.Api.Hubs;

/// <summary>
/// Hub du chat : groupes de conversation, saisie en cours, présence en ligne et signalisation des appels (WebRTC).
/// Mince : l'état en mémoire (appels, connexions) reste ici, tout ce qui touche la base passe par le dispatcher
/// (requêtes, et commandes dont les effets — diffusion, notifications — suivent l'enregistrement).
/// </summary>
[Authorize]
public class ChatHub : Hub
{
    private readonly IDispatcher _dispatcher;
    private readonly CallRegistry _calls;
    private readonly PresenceTracker _presence;
    private readonly IServiceScopeFactory _scopes;
    private readonly PushQueue _push;
    private readonly ITimeLimitedDataProtector _declineTokens;

    /// <summary>Jetons « refuser l'appel » des notifications push (valables 2 min).</summary>
    public const string DeclinePurpose = "YedPro.CallDecline";

    public ChatHub(IDispatcher dispatcher, CallRegistry calls, PresenceTracker presence, IServiceScopeFactory scopes,
        PushQueue push, IDataProtectionProvider protection)
    {
        _dispatcher = dispatcher;
        _calls = calls;
        _presence = presence;
        _scopes = scopes;
        _push = push;
        _declineTokens = protection.CreateProtector(DeclinePurpose).ToTimeLimitedDataProtector();
    }

    public override async Task OnConnectedAsync()
    {
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId is not null)
        {
            var me = Guid.Parse(userId);
            await Groups.AddToGroupAsync(Context.ConnectionId, userId);
            if (_presence.Connect(Context.ConnectionId, me))
                await BroadcastPresenceAsync(_dispatcher, Clients, me, true, null);

            // Appli ouverte depuis la notification d'un appel : l'appel sonne encore, on le présente.
            var ringing = _calls.RingingFor(me);
            if (ringing is not null) await Clients.Caller.SendAsync("IncomingCall", IncomingPayload(ringing));
        }
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        // Onglet fermé / réseau perdu en plein appel : on prévient l'autre participant.
        var call = _calls.Remove(Context.ConnectionId);
        if (call is not null) await FinishAsync(call, Context.ConnectionId);

        // Dernier onglet fermé : « hors ligne » après un court délai (évite le clignotement
        // lors d'un simple rechargement de page).
        var gone = _presence.Disconnect(Context.ConnectionId);
        if (gone is Guid user)
        {
            var scopes = _scopes;
            var presence = _presence;
            _ = Task.Run(async () =>
            {
                await Task.Delay(TimeSpan.FromSeconds(6));
                if (presence.IsOnline(user)) return;
                using var scope = scopes.CreateScope();
                var dispatcher = scope.ServiceProvider.GetRequiredService<IDispatcher>();
                var hub = scope.ServiceProvider.GetRequiredService<IHubContext<ChatHub>>();
                var lastSeen = await dispatcher.Send(new RecordLastSeenCommand(user));
                await BroadcastPresenceAsync(dispatcher, hub.Clients, user, false, lastSeen.Value);
            });
        }
        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>
    /// Prévient les personnes concernées (interlocuteurs, abonnés, artisans suivis)
    /// qu'un utilisateur passe en ligne / hors ligne.
    /// </summary>
    private static async Task BroadcastPresenceAsync(IDispatcher dispatcher, IHubClients<IClientProxy> clients, Guid user,
        bool online, DateTime? lastSeenAt)
    {
        var related = (await dispatcher.Send(new GetPresenceAudienceQuery(user))).Value;
        if (related.Count == 0) return;
        await clients.Groups(related.Select(id => id.ToString()).ToList())
            .SendAsync("PresenceChanged", user, online, lastSeenAt);
    }

    public async Task JoinConversation(string conversationId)
    {
        // Seuls les deux membres de la conversation reçoivent ses messages.
        if (!Guid.TryParse(conversationId, out var convId)) return;
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(userId, out var me)) return;
        var member = await _dispatcher.Send(new IsConversationMemberQuery(me, convId));
        if (!member.Value) return;
        await Groups.AddToGroupAsync(Context.ConnectionId, $"conv:{conversationId}");
        Context.Items[$"conv:{conversationId}"] = true;
    }

    public async Task LeaveConversation(string conversationId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"conv:{conversationId}");
        Context.Items.Remove($"conv:{conversationId}");
    }

    public async Task Typing(string conversationId)
    {
        if (!Context.Items.ContainsKey($"conv:{conversationId}")) return; // pas membre
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        await Clients.OthersInGroup($"conv:{conversationId}")
            .SendAsync("Typing", conversationId, userId);
    }

    // ---------------- APPELS AUDIO / VIDÉO (signalisation WebRTC) ----------------

    /// <summary>
    /// Lance un appel dans une conversation. Retour : "ringing", "offline" (l'autre
    /// n'est pas connecté), "busy" (déjà en appel), "self-busy" ou "forbidden".
    /// </summary>
    public async Task<string> StartCall(Guid conversationId, string kind)
    {
        var me = Context.User!.GetUserId();
        kind = CallLog.NormalizeKind(kind);

        // Pas participant, ou blocage dans un sens ou dans l'autre.
        var setup = await _dispatcher.Send(new GetCallSetupQuery(me, conversationId));
        if (setup.IsFailure) return "forbidden";
        var other = setup.Value.CalleeId;

        if (_calls.IsBusy(me)) return "self-busy";
        // Hors ligne mais abonné aux notifications push : on le fait sonner sur son téléphone.
        var canPush = setup.Value.CalleeHasPush;
        if (!_presence.IsOnline(other) && !canPush)
        {
            await RecordCallAsync(conversationId, me, kind, acceptedAt: null);
            return "offline";
        }
        if (_calls.IsBusy(other))
        {
            await RecordCallAsync(conversationId, me, kind, acceptedAt: null);
            return "busy";
        }

        var call = new CallRegistry.Call
        {
            ConversationId = conversationId,
            Kind = kind,
            CallerId = me,
            CalleeId = other,
            CallerConnection = Context.ConnectionId,
            CallerName = setup.Value.CallerName,
            CallerAvatarUrl = setup.Value.CallerAvatarUrl
        };
        if (!_calls.TryStart(call)) return "self-busy";

        // Tous les onglets ouverts de l'appelé sonnent…
        await Clients.Group(other.ToString()).SendAsync("IncomingCall", IncomingPayload(call));
        // … et ses appareils abonnés (appli fermée ou en arrière-plan) affichent l'appel entrant.
        if (canPush) RingByPush(call);
        return "ringing";
    }

    private static object IncomingPayload(CallRegistry.Call c) => new
    {
        conversationId = c.ConversationId,
        kind = c.Kind,
        callerId = c.CallerId,
        callerName = c.CallerName,
        callerAvatarUrl = c.CallerAvatarUrl,
        callerConnectionId = c.CallerConnection
    };

    /// <summary>Notification push « appel entrant » avec les boutons Répondre / Refuser.</summary>
    private void RingByPush(CallRegistry.Call call)
    {
        var token = _declineTokens.Protect($"{call.CallerConnection}|{call.CalleeId}", TimeSpan.FromMinutes(2));
        var req = Context.GetHttpContext()?.Request;
        var api = req is null ? "" : $"{req.Scheme}://{req.Host}{req.PathBase}";
        _push.Enqueue(new PushJob(call.CalleeId, lang => new PushPayload
        {
            Type = "call",
            Title = call.CallerName,
            Body = Loc.T(call.Kind == "video" ? "Appel vidéo entrant…" : "Appel vocal entrant…").Render(lang),
            Url = $"/messages/{call.ConversationId}?appel=1",
            Tag = $"call-{call.ConversationId}",
            RequireInteraction = true,
            Actions = [new PushAction("answer", Loc.T("Répondre").Render(lang)), new PushAction("decline", Loc.T("Refuser").Render(lang))],
            DeclineUrl = $"{api}/calls/decline?token={Uri.EscapeDataString(token)}"
        }, TtlSeconds: 40, Urgency: "high", Topic: "call"));
    }

    /// <summary>L'appel a été pris ou refusé : les autres appareils arrêtent d'afficher la sonnerie.</summary>
    /// Titre et texte servent au service worker s'il doit remplacer la sonnerie par une notification silencieuse.
    internal static void StopRingingPush(PushQueue push, CallRegistry.Call call, bool accepted) =>
        push.Enqueue(new PushJob(call.CalleeId, lang => new PushPayload
        {
            Type = "call-end",
            Title = call.CallerName,
            Body = Loc.T(accepted ? "Appel pris sur un autre appareil" : "Appel refusé").Render(lang),
            Url = $"/messages/{call.ConversationId}",
            Tag = $"call-{call.ConversationId}"
        }, TtlSeconds: 60, Urgency: "high", Topic: "call"));

    /// <summary>L'appelé décroche ou refuse. Faux si l'appel n'existe plus (annulé entre-temps).</summary>
    public async Task<bool> AnswerCall(string callerConnectionId, bool accept)
    {
        var me = Context.User!.GetUserId();

        if (accept)
        {
            var call = _calls.Accept(callerConnectionId, Context.ConnectionId, me);
            if (call is null) return false;
            await Clients.Client(callerConnectionId).SendAsync("CallAccepted", call.ConversationId);
            // Les autres onglets (et appareils) de l'appelé arrêtent de sonner.
            await Clients.OthersInGroup(me.ToString()).SendAsync("CallHandled", call.ConversationId);
            StopRingingPush(_push, call, accepted: true);
            return true;
        }

        var rejected = _calls.Reject(callerConnectionId, me);
        if (rejected is null) return false;
        await Clients.Client(callerConnectionId).SendAsync("CallRejected", rejected.ConversationId);
        await Clients.OthersInGroup(me.ToString()).SendAsync("CallHandled", rejected.ConversationId);
        StopRingingPush(_push, rejected, accepted: false);
        // Refusé par l'appelé lui-même : pas de notification « appel manqué » pour lui.
        await RecordCallAsync(rejected.ConversationId, rejected.CallerId, rejected.Kind, acceptedAt: null, notifyMissed: false);
        return true;
    }

    /// <summary>Raccrocher (en communication) ou annuler (pendant la sonnerie).</summary>
    public async Task EndCall()
    {
        var call = _calls.Remove(Context.ConnectionId);
        if (call is not null) await FinishAsync(call, Context.ConnectionId);
    }

    /// <summary>
    /// Relaie un message de signalisation à l'autre participant de l'appel en cours :
    /// "offer" / "answer" (SDP), "ice" (candidat réseau), "media" (micro / caméra coupés).
    /// </summary>
    public async Task SendSignal(string type, string payload)
    {
        if (type is not ("offer" or "answer" or "ice" or "media")) return;
        if (payload.Length > 64_000) return;
        var peer = _calls.PeerOf(Context.ConnectionId);
        if (peer is null) return;
        await Clients.Client(peer).SendAsync("CallSignal", type, payload);
    }

    private async Task FinishAsync(CallRegistry.Call call, string endedByConnection)
    {
        if (call.CalleeConnection is null)
        {
            // Sonnerie interrompue (annulé ou sans réponse) : appel manqué.
            await Clients.Group(call.CalleeId.ToString()).SendAsync("CallEnded", call.ConversationId);
            await RecordCallAsync(call.ConversationId, call.CallerId, call.Kind, acceptedAt: null);
            return;
        }

        var peer = endedByConnection == call.CallerConnection ? call.CalleeConnection : call.CallerConnection;
        await Clients.Client(peer).SendAsync("CallEnded", call.ConversationId);
        await RecordCallAsync(call.ConversationId, call.CallerId, call.Kind, call.AcceptedAt);
    }

    /// <summary>
    /// Trace l'appel dans la conversation (bulle « Appel vocal · 2:35 » ou « … manqué ») ; la diffusion et la
    /// notification d'appel manqué suivent l'enregistrement (<see cref="LogCallCommand"/>).
    /// </summary>
    private Task RecordCallAsync(Guid conversationId, Guid callerId, string kind, DateTime? acceptedAt, bool notifyMissed = true) =>
        _dispatcher.Send(new LogCallCommand(conversationId, callerId, kind, acceptedAt, notifyMissed));
}
