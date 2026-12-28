using Microsoft.EntityFrameworkCore;

namespace Sna3i.Infrastructure.Persistence.Repositories;

internal sealed class ReviewRepository(AppDbContext db) : IReviewRepository
{
    public Task<bool> ExistsAsync(Guid artisanId, Guid clientId, CancellationToken ct = default) =>
        db.Reviews.AnyAsync(r => r.ArtisanId == artisanId && r.ClientId == clientId, ct);
}
