using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Hubs;
using Sna3i.Api.Models;
using Sna3i.Api.Services;
using Sna3i.Api.Services.Push;

namespace Sna3i.Api.Controllers;

public record PushKeysDto(string P256dh, string Auth);
public record PushSubscribeDto(string Endpoint, PushKeysDto Keys);
public record PushUnsubscribeDto(string Endpoint);

/// <summary>Abonnements aux notifications push (appli installée ou navigateur) et refus d'appel depuis une notification.</summary>
[ApiController]
public class PushController : ControllerBase
{
    /// <summary>
    /// Services push des navigateurs (Chrome/Edge/Opera via FCM, Firefox, Safari, Windows) : on n'envoie
    /// jamais de requête vers une autre adresse (sinon un abonnement forgé ferait appeler n'importe quel serveur).
    /// D'autres hôtes peuvent être ajoutés par configuration (WebPush:ExtraHosts).
    /// </summary>
    private static readonly string[] KnownHosts =
    {
        "fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com",
        "push.apple.com", "notify.windows.com"
    };

    private readonly AppDbContext _db;
    private readonly WebPushSender _sender;
    private readonly IConfiguration _config;

    public PushController(AppDbContext db, WebPushSender sender, IConfiguration config)
    {
        _db = db;
        _sender = sender;
        _config = config;
    }

    /// <summary>GET /push/public-key — clé VAPID à donner au navigateur pour s'abonner.</summary>
    [HttpGet("push/public-key")]
    public object PublicKey() => new { publicKey = _sender.PublicKey };

    /// <summary>POST /push/subscriptions — enregistre (ou rattache au compte connecté) l'abonnement de cet appareil.</summary>
    [Authorize]
    [HttpPost("push/subscriptions")]
    public async Task<IActionResult> Subscribe(PushSubscribeDto dto)
    {
        if (!Uri.TryCreate(dto.Endpoint, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps
            || dto.Endpoint.Length > 800 || !AllowedHost(uri.Host))
            return BadRequest("Adresse de notification non prise en charge.");
        if (!B64.TryDecode(dto.Keys?.P256dh, out var p256dh) || p256dh.Length != 65 || p256dh[0] != 0x04
            || !B64.TryDecode(dto.Keys?.Auth, out var auth) || auth.Length < 16)
            return BadRequest("Clés de notification invalides.");

        var me = User.GetUserId();
        var agent = Request.Headers.UserAgent.ToString();
        if (agent.Length > 300) agent = agent[..300];

        // Le même appareil peut changer de compte : l'abonnement suit le dernier compte connecté.
        var sub = await _db.WebPushSubscriptions.FirstOrDefaultAsync(s => s.Endpoint == dto.Endpoint);
        if (sub is null)
        {
            _db.WebPushSubscriptions.Add(new WebPushSubscription
            {
                UserId = me, Endpoint = dto.Endpoint, P256dh = dto.Keys!.P256dh, Auth = dto.Keys.Auth, UserAgent = agent
            });
        }
        else
        {
            sub.UserId = me;
            sub.P256dh = dto.Keys!.P256dh;
            sub.Auth = dto.Keys.Auth;
            sub.UserAgent = agent;
        }
        await _db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>DELETE /push/subscriptions — désabonne cet appareil (notifications coupées, déconnexion).</summary>
    [Authorize]
    [HttpDelete("push/subscriptions")]
    public async Task<IActionResult> Unsubscribe(PushUnsubscribeDto dto)
    {
        var me = User.GetUserId();
        await _db.WebPushSubscriptions.Where(s => s.Endpoint == dto.Endpoint && s.UserId == me).ExecuteDeleteAsync();
        return NoContent();
    }

    /// <summary>
    /// POST /calls/decline?token=… — bouton « Refuser » d'une notification d'appel. Le service worker n'a pas le jeton
    /// de connexion : l'autorisation est le jeton signé (2 min) glissé dans la notification.
    /// </summary>
    [AllowAnonymous]
    [HttpPost("calls/decline")]
    public async Task<IActionResult> DeclineCall([FromQuery] string token, [FromServices] CallRegistry calls,
        [FromServices] IHubContext<ChatHub> hub, [FromServices] NotificationService notify,
        [FromServices] PushQueue push, [FromServices] IDataProtectionProvider protection)
    {
        string data;
        try { data = protection.CreateProtector(ChatHub.DeclinePurpose).ToTimeLimitedDataProtector().Unprotect(token); }
        catch (System.Security.Cryptography.CryptographicException) { return BadRequest(); }

        var parts = data.Split('|');
        if (parts.Length != 2 || !Guid.TryParse(parts[1], out var calleeId)) return BadRequest();
        var call = calls.Reject(parts[0], calleeId);
        if (call is null) return NoContent(); // déjà terminé, pris ou annulé

        await hub.Clients.Client(call.CallerConnection).SendAsync("CallRejected", call.ConversationId);
        await hub.Clients.Group(calleeId.ToString()).SendAsync("CallHandled", call.ConversationId);
        ChatHub.StopRingingPush(push, call, accepted: false);
        await ChatHub.LogCallAsync(_db, hub.Clients, notify, call.ConversationId, call.CallerId, call.CalleeId,
            call.Kind, null, notifyMissed: false);
        return NoContent();
    }

    private bool AllowedHost(string host)
    {
        var extra = _config.GetSection("WebPush:ExtraHosts").Get<string[]>() ?? [];
        return KnownHosts.Concat(extra).Any(h => host.Equals(h, StringComparison.OrdinalIgnoreCase)
            || host.EndsWith("." + h, StringComparison.OrdinalIgnoreCase));
    }
}
