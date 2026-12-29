using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class SocialDirectory(AppDbContext db) : ISocialDirectory
{
    public Task<SocialUserCard> GetCardAsync(Guid userId, CancellationToken ct = default) =>
        db.Users.Where(u => u.Id == userId).Select(u => new SocialUserCard(u.FullName, u.AvatarUrl)).FirstAsync(ct);

    public async Task<IReadOnlyList<Guid>> FindMentionableAsync(Guid authorId, IReadOnlyCollection<Guid> mentionedIds,
        CancellationToken ct = default) =>
        await SocialRules.MentionableAsync(db, authorId, mentionedIds.ToList(), ct);
}
