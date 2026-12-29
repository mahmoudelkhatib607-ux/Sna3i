using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using YedPro.Application.Messaging.Commands;
using YedPro.Application.Notifications.Commands;
using YedPro.Application.Notifications.Queries;

namespace YedPro.Api.Controllers;

public record PushKeysDto(string P256dh, string Auth);
public record PushSubscribeDto(string Endpoint, PushKeysDto Keys);
public record PushUnsubscribeDto(string Endpoint);

/// <summary>Abonnements aux notifications push (appli installée ou navigateur) et refus d'appel depuis une notification.</summary>
[ApiController]
public class PushController : ApiControllerBase
{
    /// <summary>GET /push/public-key — clé VAPID à donner au navigateur pour s'abonner.</summary>
    [HttpGet("push/public-key")]
    public Task<ActionResult<PushPublicKeyDto>> PublicKey() =>
        Send(new GetPushPublicKeyQuery());

    /// <summary>
    /// POST /push/subscriptions — enregistre (ou rattache au compte connecté) l'abonnement de cet appareil.
    /// Seuls les services push des navigateurs (et les hôtes de WebPush:ExtraHosts) sont acceptés.
    /// </summary>
    [Authorize]
    [HttpPost("push/subscriptions")]
    public Task<IActionResult> Subscribe(PushSubscribeDto dto) =>
        SendNoContent(new SubscribeToPushCommand(CurrentUserId, dto.Endpoint, dto.Keys?.P256dh, dto.Keys?.Auth,
            Request.Headers.UserAgent.ToString()));

    /// <summary>DELETE /push/subscriptions — désabonne cet appareil (notifications coupées, déconnexion).</summary>
    [Authorize]
    [HttpDelete("push/subscriptions")]
    public Task<IActionResult> Unsubscribe(PushUnsubscribeDto dto) =>
        SendNoContent(new UnsubscribeFromPushCommand(CurrentUserId, dto.Endpoint));

    /// <summary>
    /// POST /calls/decline?token=… — bouton « Refuser » d'une notification d'appel. Le service worker n'a pas le jeton
    /// de connexion : l'autorisation est le jeton signé (2 min) glissé dans la notification.
    /// La logique d'appel appartient au contexte Messagerie (registre des appels et hub).
    /// </summary>
    [AllowAnonymous]
    [HttpPost("calls/decline")]
    public async Task<IActionResult> DeclineCall([FromQuery] string token, [FromServices] CallRegistry calls,
        [FromServices] IHubContext<ChatHub> hub, [FromServices] PushQueue push,
        [FromServices] IDataProtectionProvider protection)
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
        // Refusé par l'appelé lui-même : pas de notification « appel manqué » pour lui.
        await Dispatcher.Send(new LogCallCommand(call.ConversationId, call.CallerId, call.Kind, null, NotifyMissed: false));
        return NoContent();
    }
}
