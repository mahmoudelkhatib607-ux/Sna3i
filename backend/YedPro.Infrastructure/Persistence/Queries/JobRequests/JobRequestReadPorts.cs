using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries.JobRequests;

internal sealed class JobRequestCatalog(AppDbContext db) : IJobRequestCatalog
{
    public Task<bool> TradeExistsAsync(int tradeId, CancellationToken ct = default) =>
        db.Trades.AnyAsync(t => t.Id == tradeId && !t.IsArchived, ct);

    public async Task<bool> CityExistsAsync(int cityId, CancellationToken ct = default) =>
        await db.Cities.FindAsync([cityId], ct) is not null;

    public Task<string> GetTradeNameAsync(int tradeId, CancellationToken ct = default) =>
        db.Trades.Where(t => t.Id == tradeId).Select(t => t.Name).FirstAsync(ct);

    public async Task<string?> GetCityNameAsync(int cityId, CancellationToken ct = default) =>
        (await db.Cities.FindAsync([cityId], ct))?.Name;
}

internal sealed class JobRequestAudience(AppDbContext db) : IJobRequestAudience
{
    private const int MaxNotified = 100;

    public async Task<IReadOnlyList<Guid>> FindArtisansToNotifyAsync(Guid clientId, int tradeId, int? cityId, CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        City? city = cityId is { } id ? await db.Cities.FindAsync([id], ct) : null;

        // Même métier, même ville d'abord, puis même gouvernorat (hors blocages et comptes verrouillés).
        var blocked = SocialRules.BlockedWith(db, clientId);
        var candidates = db.ArtisanProfiles
            .Where(p => p.UserId != clientId && !blocked.Contains(p.UserId) && (p.User.LockoutEnd == null || p.User.LockoutEnd < now)
                        && p.ArtisanTrades.Any(t => t.TradeId == tradeId));
        if (city is not null)
            candidates = candidates.Where(p => p.User.CityId == city.Id || p.User.City!.Governorate == city.Governorate);
        return await candidates
            .OrderByDescending(p => city != null && p.User.CityId == city.Id)
            .ThenByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating)
            .Select(p => p.UserId).Take(MaxNotified).ToListAsync(ct);
    }
}
