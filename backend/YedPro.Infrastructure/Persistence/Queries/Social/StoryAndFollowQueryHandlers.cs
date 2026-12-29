using Microsoft.EntityFrameworkCore;
using YedPro.Application.Social.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Social;

internal sealed class GetActiveStoriesHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<GetActiveStoriesQuery, IReadOnlyList<StoryDto>>
{
    public async Task<Result<IReadOnlyList<StoryDto>>> Handle(GetActiveStoriesQuery query, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var stories = db.Stories.AsNoTracking().Where(s => s.ExpiresAt > now);
        if (query.ViewerId is { } me)
        {
            var blocked = SocialRules.BlockedWith(db, me);
            stories = stories.Where(s => !blocked.Contains(s.AuthorId));
        }
        var list = await stories
            .OrderByDescending(s => s.CreatedAt)
            .Select(s => new StoryDto(
                s.Id, s.AuthorId, s.Author.FullName, s.Author.AvatarUrl,
                s.MediaUrl, s.Caption, s.CreatedAt, s.ExpiresAt))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<StoryDto>>(list);
    }
}

internal sealed class GetArtisanSuggestionsHandler(AppDbContext db)
    : IQueryHandler<GetArtisanSuggestionsQuery, IReadOnlyList<ArtisanCardDto>>
{
    public async Task<Result<IReadOnlyList<ArtisanCardDto>>> Handle(GetArtisanSuggestionsQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var followed = db.Follows.Where(f => f.FollowerId == me).Select(f => f.ArtisanId);
        var suspended = SocialRules.Suspended(db);

        var list = await db.ArtisanProfiles.AsNoTracking()
            .Include(p => p.User).ThenInclude(u => u.City)
            .Include(p => p.ArtisanTrades).ThenInclude(at => at.Trade)
            .Where(p => p.UserId != me && !followed.Contains(p.UserId) && !suspended.Contains(p.UserId))
            .OrderByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating)
            .Take(10)
            .Select(p => new ArtisanCardDto(
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                p.User.City != null ? p.User.City.Name : null,
                p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<ArtisanCardDto>>(list);
    }
}

internal sealed class GetFollowedArtisansHandler(AppDbContext db)
    : IQueryHandler<GetFollowedArtisansQuery, IReadOnlyList<FollowDto>>
{
    public async Task<Result<IReadOnlyList<FollowDto>>> Handle(GetFollowedArtisansQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var list = await db.Follows.AsNoTracking()
            .Where(f => f.FollowerId == me)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => new FollowDto(
                f.ArtisanId,
                f.Artisan.FullName,
                f.Artisan.AvatarUrl,
                f.Artisan.City != null ? f.Artisan.City.Name : null))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<FollowDto>>(list);
    }
}
