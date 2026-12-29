using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class FollowRepository(AppDbContext db) : IFollowRepository
{
    public Task<bool> IsArtisanAsync(Guid userId, CancellationToken ct = default) =>
        db.Users.AnyAsync(u => u.Id == userId && u.ArtisanProfile != null, ct);

    public Task<bool> ExistsAsync(Guid followerId, Guid artisanId, CancellationToken ct = default) =>
        db.Follows.AnyAsync(f => f.FollowerId == followerId && f.ArtisanId == artisanId, ct);

    public Task<Follow?> GetAsync(Guid followerId, Guid artisanId, CancellationToken ct = default) =>
        db.Follows.FirstOrDefaultAsync(f => f.FollowerId == followerId && f.ArtisanId == artisanId, ct);

    public void Add(Follow follow) => db.Follows.Add(follow);

    public void Remove(Follow follow) => db.Follows.Remove(follow);
}
