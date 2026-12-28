using Microsoft.AspNetCore.SignalR;
using Sna3i.Api.Data;
using Sna3i.Api.Enums;
using Sna3i.Api.Hubs;
using Sna3i.Api.Models;

namespace Sna3i.Api.Services;

public class NotificationService
{
    private readonly AppDbContext _db;
    private readonly IHubContext<NotificationHub> _hub;

    public NotificationService(AppDbContext db, IHubContext<NotificationHub> hub)
    {
        _db = db;
        _hub = hub;
    }

    /// <summary>Persiste une notification et la pousse en temps réel via SignalR.</summary>
    public Task PushAsync(Guid userId, NotificationType type, string title, string? body = null, string? linkUrl = null)
        => NotifyAsync(userId, type, title, body, linkUrl);

    /// <summary>
    /// Même notification pour plusieurs destinataires : une seule écriture en base (au lieu d'une par
    /// destinataire), puis un envoi temps réel à chacun.
    /// </summary>
    public async Task PushManyAsync(IReadOnlyCollection<Guid> userIds, NotificationType type, string title, string? body = null, string? linkUrl = null)
    {
        if (userIds.Count == 0) return;
        var now = DateTime.UtcNow;
        var list = userIds.Distinct().Select(id => new Notification
        {
            Id = Guid.NewGuid(), UserId = id, Type = type, Title = title, Body = body,
            LinkUrl = linkUrl, IsRead = false, CreatedAt = now
        }).ToList();
        _db.Notifications.AddRange(list);
        await _db.SaveChangesAsync();

        await Task.WhenAll(list.Select(n => _hub.Clients.Group(n.UserId.ToString()).SendAsync("ReceiveNotification", new
        {
            n.Id, type = (int)n.Type, n.Title, n.Body, n.LinkUrl, n.IsRead, n.CreatedAt
        })));
    }

    public async Task NotifyAsync(Guid userId, NotificationType type, string title, string? body = null, string? linkUrl = null)
    {
        var n = new Notification
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Type = type,
            Title = title,
            Body = body,
            LinkUrl = linkUrl,
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };
        _db.Notifications.Add(n);
        await _db.SaveChangesAsync();

        await _hub.Clients.Group(userId.ToString()).SendAsync("ReceiveNotification", new
        {
            n.Id,
            type = (int)n.Type,
            n.Title,
            n.Body,
            n.LinkUrl,
            n.IsRead,
            n.CreatedAt
        });
    }
}
