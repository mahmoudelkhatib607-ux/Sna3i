using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class UserBlockRepository(AppDbContext db) : IUserBlockRepository
{
    public async Task<UserBlock?> GetAsync(Guid blockerId, Guid blockedId, CancellationToken ct = default) =>
        await db.UserBlocks.FindAsync([blockerId, blockedId], ct);

    public void Add(UserBlock block) => db.UserBlocks.Add(block);

    public void Remove(UserBlock block) => db.UserBlocks.Remove(block);

    public async Task RemoveFollowsBetweenAsync(Guid a, Guid b, CancellationToken ct = default) =>
        db.Follows.RemoveRange(await db.Follows
            .Where(f => (f.FollowerId == a && f.ArtisanId == b) || (f.FollowerId == b && f.ArtisanId == a)).ToListAsync(ct));
}

internal sealed class UserPreferences(AppDbContext db) : IUserPreferences
{
    public Task SetLanguageAsync(Guid userId, string language, CancellationToken ct = default) =>
        db.Users.Where(u => u.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(u => u.Language, language), ct);
}
