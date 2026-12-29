using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Artisans;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class ArtisanProfileRepository(AppDbContext db) : IArtisanProfileRepository
{
    public async Task<ArtisanProfile?> GetAsync(Guid artisanId, CancellationToken ct = default) =>
        await db.ArtisanProfiles.FindAsync([artisanId], ct);

    public Task<ArtisanProfile?> GetWithTradesAndAccountAsync(Guid artisanId, CancellationToken ct = default) =>
        db.ArtisanProfiles
            .Include(x => x.ArtisanTrades).Include(x => x.User)
            .FirstOrDefaultAsync(x => x.UserId == artisanId, ct);

    public Task<bool> ExistsAsync(Guid artisanId, CancellationToken ct = default) =>
        db.ArtisanProfiles.AnyAsync(p => p.UserId == artisanId, ct);

    public void Add(ArtisanProfile profile) => db.ArtisanProfiles.Add(profile);

    public async Task<ApplicationUser?> FindAccountAsync(Guid userId, CancellationToken ct = default) =>
        await db.Users.FindAsync([userId], ct);
}

internal sealed class PortfolioRepository(AppDbContext db) : IPortfolioRepository
{
    public async Task<PortfolioItem?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.PortfolioItems.FindAsync([id], ct);

    public Task<int> CountByArtisanAsync(Guid artisanId, CancellationToken ct = default) =>
        db.PortfolioItems.CountAsync(x => x.ArtisanId == artisanId, ct);

    public void Add(PortfolioItem item) => db.PortfolioItems.Add(item);

    public void Remove(PortfolioItem item) => db.PortfolioItems.Remove(item);
}

internal sealed class ProfileViewRepository(AppDbContext db) : IProfileViewRepository
{
    public async Task AddIfAbsentAsync(ProfileView view, CancellationToken ct = default)
    {
        if (await db.ProfileViews.AnyAsync(v => v.ArtisanId == view.ArtisanId && v.Day == view.Day
                                                && v.VisitorKey == view.VisitorKey, ct))
            return;
        try
        {
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO ProfileViews (ArtisanId, VisitorKey, Day, ViewedAt) VALUES ({view.ArtisanId}, {view.VisitorKey}, {view.Day.ToDateTime(TimeOnly.MinValue)}, {view.ViewedAt})",
                ct);
        }
        catch (SqlException) { /* visite simultanée déjà comptée (index unique) */ }
    }
}
