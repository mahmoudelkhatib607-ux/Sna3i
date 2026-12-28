using Microsoft.EntityFrameworkCore;

namespace Sna3i.Infrastructure.Notifications;

/// <summary>Adaptateur du port <see cref="INotificationService"/> : cloche (base), temps réel (SignalR) et push.</summary>
public class NotificationService : INotificationService
{
    private readonly AppDbContext _db;
    private readonly IRealtimeNotifier _realtime;
    private readonly PushQueue _push;

    public NotificationService(AppDbContext db, IRealtimeNotifier realtime, PushQueue push)
    {
        _db = db;
        _realtime = realtime;
        _push = push;
    }

    /// <summary>
    /// Persiste une notification dans la langue du destinataire, la pousse en temps réel (SignalR)
    /// et l'envoie en notification push sur ses appareils abonnés (appli fermée).
    /// </summary>
    public Task PushAsync(Guid userId, NotificationType type, LocText title, LocText? body = null,
        string? linkUrl = null, PushOptions? push = null)
        => PushManyAsync(new[] { userId }, type, title, body, linkUrl, push);

    public Task NotifyAsync(Guid userId, NotificationType type, LocText title, LocText? body = null, string? linkUrl = null)
        => PushAsync(userId, type, title, body, linkUrl);

    /// <summary>
    /// Même notification pour plusieurs destinataires : une seule écriture en base (au lieu d'une par
    /// destinataire), puis un envoi temps réel et push à chacun.
    /// </summary>
    public async Task PushManyAsync(IReadOnlyCollection<Guid> userIds, NotificationType type, LocText title,
        LocText? body = null, string? linkUrl = null, PushOptions? push = null)
    {
        if (userIds.Count == 0) return;
        var ids = userIds.Distinct().ToList();
        var langs = await _db.Users.Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, u.Language })
            .ToDictionaryAsync(u => u.Id, u => Langs.Normalize(u.Language));

        var now = DateTime.UtcNow;
        var list = ids.Select(id =>
        {
            var lang = langs.GetValueOrDefault(id, Langs.Fr);
            return new Notification
            {
                Id = Guid.NewGuid(), UserId = id, Type = type,
                Title = title.Render(lang), Body = body?.Render(lang),
                LinkUrl = linkUrl, IsRead = false, CreatedAt = now
            };
        }).ToList();
        _db.Notifications.AddRange(list);
        await _db.SaveChangesAsync();

        await Task.WhenAll(list.Select(n => _realtime.SendToUserAsync(n.UserId, "ReceiveNotification", new
        {
            n.Id, type = (int)n.Type, n.Title, n.Body, n.LinkUrl, n.IsRead, n.CreatedAt
        })));

        foreach (var id in ids)
            _push.Enqueue(new PushJob(id, lang => new PushPayload
            {
                Type = push?.Type ?? "notification",
                Title = Excerpt((push?.Title ?? title).Render(lang), 80)!,
                Body = Excerpt((push?.Body ?? body)?.Render(lang), 160),
                Url = linkUrl,
                Tag = push?.Tag
            }, push?.TtlSeconds ?? 86400, push?.Urgency ?? "normal"));
    }

    private static string? Excerpt(string? s, int max) =>
        s is null ? null : s.Length > max ? s[..max].TrimEnd() + "…" : s;
}
