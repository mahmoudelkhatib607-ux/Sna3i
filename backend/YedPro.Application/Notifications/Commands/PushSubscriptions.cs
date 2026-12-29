namespace YedPro.Application.Notifications.Commands;

/// <summary>Enregistre l'abonnement push de cet appareil, ou le rattache au compte connecté.</summary>
public sealed record SubscribeToPushCommand(Guid UserId, string? Endpoint, string? P256dh, string? Auth, string? UserAgent)
    : ICommand;

/// <summary>Désabonne cet appareil (notifications coupées, déconnexion) ; sans effet s'il n'est pas à cet utilisateur.</summary>
public sealed record UnsubscribeFromPushCommand(Guid UserId, string? Endpoint) : ICommand;

internal sealed class SubscribeToPushHandler(IWebPushSubscriptionRepository subscriptions, IWebPushSettings settings,
    TimeProvider clock) : ICommandHandler<SubscribeToPushCommand>
{
    public async Task<Result<Unit>> Handle(SubscribeToPushCommand cmd, CancellationToken ct)
    {
        var endpoint = PushEndpoint.Create(cmd.Endpoint, settings.ExtraHosts);
        if (endpoint.IsFailure) return endpoint.Error;
        var keys = PushKeys.Create(cmd.P256dh, cmd.Auth);
        if (keys.IsFailure) return keys.Error;

        // Le même appareil peut changer de compte : l'abonnement suit le dernier compte connecté.
        var subscription = await subscriptions.FindByEndpointAsync(endpoint.Value.Value, ct);
        if (subscription is null)
            subscriptions.Add(WebPushSubscription.Create(cmd.UserId, endpoint.Value, keys.Value, cmd.UserAgent,
                clock.GetUtcNow().UtcDateTime));
        else
            subscription.Renew(cmd.UserId, keys.Value, cmd.UserAgent);
        return Unit.Value;
    }
}

internal sealed class UnsubscribeFromPushHandler(IWebPushSubscriptionRepository subscriptions)
    : ICommandHandler<UnsubscribeFromPushCommand>
{
    public async Task<Result<Unit>> Handle(UnsubscribeFromPushCommand cmd, CancellationToken ct)
    {
        if (cmd.Endpoint is null) return Unit.Value;
        var subscription = await subscriptions.FindByEndpointAsync(cmd.Endpoint, ct);
        if (subscription is not null && subscription.BelongsTo(cmd.UserId)) subscriptions.Remove(subscription);
        return Unit.Value;
    }
}
