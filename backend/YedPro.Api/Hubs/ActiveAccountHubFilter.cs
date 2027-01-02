using Microsoft.AspNetCore.SignalR;

namespace YedPro.Api.Hubs;

/// <summary>
/// Temps réel d'un compte suspendu, ou dont le mot de passe vient de changer : sa connexion est coupée tout de suite
/// (<see cref="LiveConnections"/>), et au plus tard à sa prochaine action.
/// </summary>
public sealed class ActiveAccountHubFilter(ActiveAccounts accounts, LiveConnections connections) : IHubFilter
{
    public async ValueTask<object?> InvokeMethodAsync(HubInvocationContext ctx, Func<HubInvocationContext, ValueTask<object?>> next)
    {
        if (ctx.Context.User is { } user && await accounts.FindAsync(user) is null)
        {
            ctx.Context.Abort();
            throw new HubException("Session terminée.");
        }
        return await next(ctx);
    }

    public Task OnConnectedAsync(HubLifetimeContext context, Func<HubLifetimeContext, Task> next)
    {
        if (context.Context.User is { } user) connections.Add(context.Context.ConnectionId, user.GetUserId(), context.Context.Abort);
        return next(context);
    }

    public Task OnDisconnectedAsync(HubLifetimeContext context, Exception? exception, Func<HubLifetimeContext, Exception?, Task> next)
    {
        connections.Remove(context.Context.ConnectionId);
        return next(context, exception);
    }
}
