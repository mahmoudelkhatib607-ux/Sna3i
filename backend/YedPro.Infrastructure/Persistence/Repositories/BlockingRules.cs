namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class BlockingRules(AppDbContext db) : IBlockingRules
{
    public Task<bool> IsBlockedEitherWayAsync(Guid a, Guid b, CancellationToken ct = default) =>
        SocialRules.IsBlockedEitherWayAsync(db, a, b);
}
