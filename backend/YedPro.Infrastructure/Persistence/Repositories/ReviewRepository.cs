using Microsoft.EntityFrameworkCore;
using YedPro.Infrastructure.Persistence.Queries.Reviews;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class ReviewRepository(AppDbContext db) : IReviewRepository
{
    public Task<bool> ExistsAsync(Guid artisanId, Guid clientId, CancellationToken ct = default) =>
        db.Reviews.AnyAsync(r => r.ArtisanId == artisanId && r.ClientId == clientId, ct);

    public async Task<Review?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.Reviews.FindAsync([id], ct);

    public void Add(Review review) => db.Reviews.Add(review);

    public Task<Guid?> FindEligibleQuoteAsync(Guid clientId, Guid artisanId, CancellationToken ct = default) =>
        ReviewEligibilityQueries.EligibleQuoteAsync(db, clientId, artisanId, ct);

    public async Task<(long Sum, int Count)> GetVisibleRatingTotalsAsync(Guid artisanId, Guid excludedReviewId,
        CancellationToken ct = default)
    {
        var totals = await db.Reviews
            .Where(r => r.ArtisanId == artisanId && !r.IsHidden && r.Id != excludedReviewId)
            .GroupBy(r => 1)
            .Select(g => new { Sum = g.Sum(r => (long)r.Rating), Count = g.Count() })
            .FirstOrDefaultAsync(ct);
        return totals is null ? (0, 0) : (totals.Sum, totals.Count);
    }
}
