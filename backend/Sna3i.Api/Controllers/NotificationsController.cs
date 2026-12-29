using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sna3i.Application.Notifications.Commands;
using Sna3i.Application.Notifications.Queries;

namespace Sna3i.Api.Controllers;

/// <summary>Notifications de la cloche : liste, non lues, lecture.</summary>
[Authorize]
[ApiController]
[Route("notifications")]
public class NotificationsController : ApiControllerBase
{
    /// <summary>GET /notifications — mes notifications (récentes d'abord).</summary>
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<NotificationDto>>> Mine() =>
        Send(new GetMyNotificationsQuery(CurrentUserId));

    /// <summary>GET /notifications/unread-count — nombre de notifications non lues.</summary>
    [HttpGet("unread-count")]
    public Task<ActionResult<int>> UnreadCount() =>
        Send(new GetUnreadNotificationCountQuery(CurrentUserId));

    /// <summary>POST /notifications/{id}/read — marquer une de mes notifications comme lue.</summary>
    [HttpPost("{id:guid}/read")]
    public Task<IActionResult> MarkRead(Guid id) =>
        SendNoContent(new MarkNotificationReadCommand(CurrentUserId, id));

    /// <summary>POST /notifications/read-all — tout marquer comme lu.</summary>
    [HttpPost("read-all")]
    public Task<IActionResult> MarkAllRead() =>
        SendNoContent(new MarkAllNotificationsReadCommand(CurrentUserId));
}
