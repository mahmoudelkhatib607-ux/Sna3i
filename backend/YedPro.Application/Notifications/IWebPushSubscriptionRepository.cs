namespace YedPro.Application.Notifications;

/// <summary>Dépôt des abonnements push (un par appareil, identifié par l'adresse de son service push).</summary>
public interface IWebPushSubscriptionRepository
{
    Task<WebPushSubscription?> FindByEndpointAsync(string endpoint, CancellationToken ct = default);
    void Add(WebPushSubscription subscription);
    void Remove(WebPushSubscription subscription);
}
