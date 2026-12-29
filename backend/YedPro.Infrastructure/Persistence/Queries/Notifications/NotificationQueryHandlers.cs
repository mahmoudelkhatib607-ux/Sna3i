using Microsoft.EntityFrameworkCore;
using YedPro.Application.Notifications.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Notifications;

internal sealed class GetMyNotificationsHandler(AppDbContext db)
    : IQueryHandler<GetMyNotificationsQuery, IReadOnlyList<NotificationDto>>
{
    public async Task<Result<IReadOnlyList<NotificationDto>>> Handle(GetMyNotificationsQuery query, CancellationToken ct)
    {
        var notifications = await db.Notifications.AsNoTracking().Where(n => n.UserId == query.UserId)
            .OrderByDescending(n => n.CreatedAt).Take(50)
            .Select(n => new NotificationDto(n.Id, n.Type, n.Title, n.Body, n.LinkUrl, n.IsRead, n.CreatedAt))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<NotificationDto>>(notifications);
    }
}

internal sealed class GetUnreadNotificationCountHandler(AppDbContext db) : IQueryHandler<GetUnreadNotificationCountQuery, int>
{
    public async Task<Result<int>> Handle(GetUnreadNotificationCountQuery query, CancellationToken ct) =>
        await db.Notifications.CountAsync(n => n.UserId == query.UserId && !n.IsRead, ct);
}
