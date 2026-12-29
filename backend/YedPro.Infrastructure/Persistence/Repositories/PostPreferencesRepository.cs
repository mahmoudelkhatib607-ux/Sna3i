using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class PostPreferencesRepository(AppDbContext db) : IPostPreferencesRepository
{
    public async Task<HiddenPost?> FindHiddenAsync(Guid userId, Guid postId, CancellationToken ct = default) =>
        await db.HiddenPosts.FindAsync([userId, postId], ct);

    public void AddHidden(HiddenPost hidden) => db.HiddenPosts.Add(hidden);

    public Task UnhideAsync(Guid userId, Guid postId, CancellationToken ct = default) =>
        db.HiddenPosts.Where(h => h.UserId == userId && h.PostId == postId).ExecuteDeleteAsync(ct);

    public async Task<SavedPost?> FindSavedAsync(Guid userId, Guid postId, CancellationToken ct = default) =>
        await db.SavedPosts.FindAsync([userId, postId], ct);

    public void AddSaved(SavedPost saved) => db.SavedPosts.Add(saved);

    public Task UnsaveAsync(Guid userId, Guid postId, CancellationToken ct = default) =>
        db.SavedPosts.Where(s => s.UserId == userId && s.PostId == postId).ExecuteDeleteAsync(ct);
}
