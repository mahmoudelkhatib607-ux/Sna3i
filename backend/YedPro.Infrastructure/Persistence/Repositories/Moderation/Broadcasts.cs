using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Commands;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

internal sealed class Broadcasts(AppDbContext db, IRealtimeNotifier realtime, IOnlineUsers online, PushQueue push, TimeProvider clock) : IBroadcasts
{
    /// <summary>Notifications enregistrées à la fois.</summary>
    private const int BatchSize = 1000;
    private const string Link = "/notifications";

    public void Add(Broadcast broadcast) => db.Broadcasts.Add(broadcast);

    public Task<int> CountAsync(BroadcastAudience audience, Guid senderId, CancellationToken ct = default) =>
        Matching(audience, senderId).CountAsync(ct);

    private IQueryable<ApplicationUser> Matching(BroadcastAudience a, Guid senderId)
    {
        var users = db.Users.AsNoTracking().Where(ApplicationUser.NotSuspendedAt(clock.GetUtcNow())).Where(u => u.Id != senderId);
        if (a.Role == Roles.Artisan || a.TradeId is not null) users = users.Where(u => u.ArtisanProfile != null);
        if (a.Role == Roles.Client) users = users.Where(u => u.ArtisanProfile == null);
        if (a.TradeId is { } trade) users = users.Where(u => u.ArtisanProfile!.ArtisanTrades.Any(t => t.TradeId == trade));
        if (!string.IsNullOrWhiteSpace(a.Governorate)) users = users.Where(u => u.City!.Governorate == a.Governorate);
        return users;
    }

    public async Task DeliverAsync(Guid broadcastId, CancellationToken ct = default)
    {
        var broadcast = await db.Broadcasts.AsNoTracking().SingleAsync(b => b.Id == broadcastId, ct);
        var people = await Matching(broadcast.Audience, broadcast.AdminId).Select(u => new { u.Id, u.Language }).ToListAsync(ct);
        var withPush = (await db.WebPushSubscriptions.Select(s => s.UserId).Distinct().ToListAsync(ct)).ToHashSet();
        var now = clock.GetUtcNow().UtcDateTime;

        foreach (var batch in people.Chunk(BatchSize))
        {
            var notifications = batch.Select(p =>
            {
                var (title, body) = broadcast.TextFor(p.Language);
                return Notification.Create(p.Id, NotificationType.Announcement, title, body, Link, now);
            }).ToList();
            db.ChangeTracker.Clear();
            db.Notifications.AddRange(notifications);
            await db.SaveChangesAsync(ct);

            var connected = online.OnlineAmong(batch.Select(p => p.Id));
            await Task.WhenAll(notifications.Where(n => connected.Contains(n.UserId)).Select(n =>
                realtime.SendToUserAsync(n.UserId, "ReceiveNotification",
                    new { n.Id, type = (int)n.Type, n.Title, n.Body, n.LinkUrl, n.IsRead, n.CreatedAt }, ct)));
            foreach (var n in notifications.Where(n => withPush.Contains(n.UserId)))
                push.Enqueue(new PushJob(n.UserId, _ => new PushPayload { Title = n.Title, Body = n.Body, Url = Link, Tag = "yedpro-" + broadcastId }));
        }
        db.ChangeTracker.Clear();
    }
}
