using Microsoft.AspNetCore.SignalR;

namespace YedPro.Api.Hubs;

/// <summary>Un compte suspendu pendant qu'il est connecté au temps réel perd sa connexion à sa prochaine action.</summary>
public sealed class ActiveAccountHubFilter(ActiveAccounts accounts) : IHubFilter
{
    public async ValueTask<object?> InvokeMethodAsync(HubInvocationContext ctx, Func<HubInvocationContext, ValueTask<object?>> next)
    {
        if (ctx.Context.User is { } user && !await accounts.IsActiveAsync(user.GetUserId()))
        {
            ctx.Context.Abort();
            throw new HubException("Compte suspendu.");
        }
        return await next(ctx);
    }
}
