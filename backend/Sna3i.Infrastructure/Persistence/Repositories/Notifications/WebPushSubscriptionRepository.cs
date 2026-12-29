using Microsoft.EntityFrameworkCore;
using Sna3i.Application.Notifications;

namespace Sna3i.Infrastructure.Persistence.Repositories.Notifications;

internal sealed class WebPushSubscriptionRepository(AppDbContext db) : IWebPushSubscriptionRepository
{
    public Task<WebPushSubscription?> FindByEndpointAsync(string endpoint, CancellationToken ct = default) =>
        db.WebPushSubscriptions.FirstOrDefaultAsync(s => s.Endpoint == endpoint, ct);

    public void Add(WebPushSubscription subscription) => db.WebPushSubscriptions.Add(subscription);

    public void Remove(WebPushSubscription subscription) => db.WebPushSubscriptions.Remove(subscription);
}
