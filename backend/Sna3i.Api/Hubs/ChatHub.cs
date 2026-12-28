using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;
using Sna3i.Api.Services.Push;

namespace Sna3i.Api.Hubs;

[Authorize]
public class ChatHub : Hub
{
    private readonly AppDbContext _db;
    private readonly CallRegistry _calls;
    private readonly NotificationService _notify;
    private readonly PresenceTracker _presence;
    private readonly IServiceScopeFactory _scopes;
    private readonly PushQueue _push;
    private readonly ITimeLimitedDataProtector _declineTokens;

    /// <summary>Jetons « refuser l'appel » des notifications push (valables 2 min).</summary>
    public const string DeclinePurpose = "Sna3i.CallDecline";

    public ChatHub(AppDbContext db, CallRegistry calls, NotificationService notify,
        PresenceTracker presence, IServiceScopeFactory scopes, PushQueue push, IDataProtectionProvider protection)
    {
        _db = db;
        _calls = calls;
        _notify = notify;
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
                await BroadcastPresenceAsync(_db, Clients, me, true, null);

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
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var hub = scope.ServiceProvider.GetRequiredService<IHubContext<ChatHub>>();
                var now = DateTime.UtcNow;
                await db.Users.Where(u => u.Id == user).ExecuteUpdateAsync(s => s.SetProperty(u => u.LastSeenAt, now));
                await BroadcastPresenceAsync(db, hub.Clients, user, false, now);
            });
        }
        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>
    /// Prévient les personnes concernées (interlocuteurs, abonnés, artisans suivis)
    /// qu'un utilisateur passe en ligne / hors ligne.
    /// </summary>
    private static async Task BroadcastPresenceAsync(AppDbContext db, IHubClients<IClientProxy> clients, Guid user, bool online, DateTime? lastSeenAt)
    {
        var related = await db.Conversations.Where(c => c.ClientId == user || c.ArtisanId == user)
                .Select(c => c.ClientId == user ? c.ArtisanId : c.ClientId)
            .Union(db.Follows.Where(f => f.ArtisanId == user).Select(f => f.FollowerId))
            .Union(db.Follows.Where(f => f.FollowerId == user).Select(f => f.ArtisanId))
            .Except(Services.SocialRules.BlockedWith(db, user))
            .ToListAsync();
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
        var member = await _db.Conversations.AnyAsync(c => c.Id == convId && (c.ClientId == me || c.ArtisanId == me));
        if (!member) return;
        await Groups.AddToGroupAsync(Context.ConnectionId, $"conv:{conversationId}");
    }

    public async Task LeaveConversation(string conversationId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"conv:{conversationId}");
    }

    public async Task Typing(string conversationId)
    {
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
        kind = kind == "video" ? "video" : "audio";

        var conv = await _db.Conversations.FindAsync(conversationId);
        if (conv is null || (conv.ClientId != me && conv.ArtisanId != me)) return "forbidden";
        var other = conv.ClientId == me ? conv.ArtisanId : conv.ClientId;

        if (await SocialRules.IsBlockedEitherWayAsync(_db, me, other)) return "forbidden";
        if (_calls.IsBusy(me)) return "self-busy";
        // Hors ligne mais abonné aux notifications push : on le fait sonner sur son téléphone.
        var canPush = await _db.WebPushSubscriptions.AnyAsync(s => s.UserId == other);
        if (!_presence.IsOnline(other) && !canPush)
        {
            await LogCallAsync(conversationId, me, other, kind, null);
            return "offline";
        }
        if (_calls.IsBusy(other))
        {
            await LogCallAsync(conversationId, me, other, kind, null);
            return "busy";
        }

        var caller = await _db.Users.FindAsync(me);
        var call = new CallRegistry.Call
        {
            ConversationId = conversationId,
            Kind = kind,
            CallerId = me,
            CalleeId = other,
            CallerConnection = Context.ConnectionId,
            CallerName = caller?.FullName ?? "",
            CallerAvatarUrl = caller?.AvatarUrl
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
        var api = req is null ? "" : $"{req.Scheme}://{req.Host}";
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
        await LogCallAsync(rejected.ConversationId, rejected.CallerId, rejected.CalleeId, rejected.Kind, null, notifyMissed: false);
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
            await LogCallAsync(call.ConversationId, call.CallerId, call.CalleeId, call.Kind, null);
            return;
        }

        var peer = endedByConnection == call.CallerConnection ? call.CalleeConnection : call.CallerConnection;
        await Clients.Client(peer).SendAsync("CallEnded", call.ConversationId);
        var seconds = (int)Math.Max(0, (DateTime.UtcNow - call.AcceptedAt!.Value).TotalSeconds);
        await LogCallAsync(call.ConversationId, call.CallerId, call.CalleeId, call.Kind, seconds);
    }

    /// <summary>
    /// Trace l'appel dans la conversation (bulle « Appel vocal · 2:35 » ou « … manqué »)
    /// et notifie l'appelé d'un appel manqué.
    /// AttachmentType = "call", AttachmentUrl = "{kind}|{secondes|missed}".
    /// </summary>
    private Task LogCallAsync(Guid conversationId, Guid callerId, Guid calleeId, string kind, int? seconds, bool notifyMissed = true)
        => LogCallAsync(_db, Clients, _notify, conversationId, callerId, calleeId, kind, seconds, notifyMissed);

    internal static async Task LogCallAsync(AppDbContext db, IHubClients<IClientProxy> clients, NotificationService notify,
        Guid conversationId, Guid callerId, Guid calleeId, string kind, int? seconds, bool notifyMissed = true)
    {
        var label = kind == "video" ? "Appel vidéo" : "Appel vocal";
        var msg = new Message
        {
            ConversationId = conversationId,
            SenderId = callerId,
            Body = seconds is null ? $"{label} manqué" : $"{label} · {FormatDuration(seconds.Value)}",
            AttachmentType = "call",
            AttachmentUrl = $"{kind}|{(seconds?.ToString() ?? "missed")}"
        };
        db.Messages.Add(msg);
        var conv = await db.Conversations.FindAsync(conversationId);
        if (conv is not null) conv.LastMessageAt = msg.SentAt;
        await db.SaveChangesAsync();

        var dto = new MessageDto(msg.Id, conversationId, callerId, msg.Body, msg.SentAt, null, msg.AttachmentUrl, msg.AttachmentType);
        await clients.Group($"conv:{conversationId}").SendAsync("ReceiveMessage", dto);

        if (seconds is null && notifyMissed)
        {
            var callerName = (await db.Users.FindAsync(callerId))?.FullName;
            // Même tag que la sonnerie push : la notification « appel manqué » la remplace.
            await notify.PushAsync(calleeId, NotificationType.Message, "Appel manqué",
                Loc.T("{0} a essayé de vous joindre ({1}).", callerName ?? (object)Loc.T("Quelqu'un"), Loc.T(kind == "video" ? "appel vidéo" : "appel vocal")),
                $"/messages/{conversationId}", new PushOptions(Tag: $"call-{conversationId}", Urgency: "high"));
        }
    }

    private static string FormatDuration(int s) =>
        s >= 3600 ? $"{s / 3600}:{s % 3600 / 60:00}:{s % 60:00}" : $"{s / 60}:{s % 60:00}";
}
