namespace YedPro.Application.Notifications.Commands;

/// <summary>Le destinataire lit une notification.</summary>
public sealed record MarkNotificationReadCommand(Guid UserId, Guid NotificationId) : ICommand;

/// <summary>Le destinataire marque toutes ses notifications comme lues.</summary>
public sealed record MarkAllNotificationsReadCommand(Guid UserId) : ICommand;

internal sealed class MarkNotificationReadHandler(INotificationRepository notifications)
    : ICommandHandler<MarkNotificationReadCommand>
{
    public async Task<Result<Unit>> Handle(MarkNotificationReadCommand cmd, CancellationToken ct)
    {
        var notification = await notifications.GetForUserAsync(cmd.NotificationId, cmd.UserId, ct);
        if (notification is null) return NotificationErrors.NotFound;
        notification.MarkRead();
        return Unit.Value;
    }
}

internal sealed class MarkAllNotificationsReadHandler(INotificationRepository notifications)
    : ICommandHandler<MarkAllNotificationsReadCommand>
{
    public async Task<Result<Unit>> Handle(MarkAllNotificationsReadCommand cmd, CancellationToken ct)
    {
        await notifications.MarkAllReadAsync(cmd.UserId, ct);
        return Unit.Value;
    }
}
