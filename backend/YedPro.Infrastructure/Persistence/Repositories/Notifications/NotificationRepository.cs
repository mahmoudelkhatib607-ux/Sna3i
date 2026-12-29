using Microsoft.EntityFrameworkCore;
using YedPro.Application.Notifications;

namespace YedPro.Infrastructure.Persistence.Repositories.Notifications;

internal sealed class NotificationRepository(AppDbContext db) : INotificationRepository
{
    public Task<Notification?> GetForUserAsync(Guid notificationId, Guid userId, CancellationToken ct = default) =>
        db.Notifications.FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId, ct);

    public Task MarkAllReadAsync(Guid userId, CancellationToken ct = default) =>
        db.Notifications.Where(n => n.UserId == userId && !n.IsRead)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true), ct);
}
