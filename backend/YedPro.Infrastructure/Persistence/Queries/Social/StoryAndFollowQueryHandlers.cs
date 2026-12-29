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

/// <summary>
/// Artisans à suivre : d'abord ceux de ma délégation, puis de mon gouvernorat, puis les plus proches.
/// À proximité égale : vérifiés d'abord, puis les mieux notés, en tenant compte du nombre d'avis.
/// </summary>
internal sealed class GetArtisanSuggestionsHandler(AppDbContext db)
    : IQueryHandler<GetArtisanSuggestionsQuery, IReadOnlyList<ArtisanCardDto>>
{
    /// <summary>
    /// Note pondérée : chaque artisan part avec 10 avis fictifs à 3,5. Un seul avis à 5 étoiles donne 3,6 ;
    /// 40 avis à 4,8 donnent 4,5.
    /// </summary>
    private const double PriorRating = 3.5;
    private const double PriorReviews = 10;

    public async Task<Result<IReadOnlyList<ArtisanCardDto>>> Handle(GetArtisanSuggestionsQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var followed = db.Follows.Where(f => f.FollowerId == me).Select(f => f.ArtisanId);
        var suspended = SocialRules.Suspended(db);

        var home = await db.Users.Where(u => u.Id == me && u.City != null)
            .Select(u => new { u.City!.Id, u.City.Governorate, u.City.Latitude, u.City.Longitude }).FirstOrDefaultAsync(ct);

        var candidates = db.ArtisanProfiles.AsNoTracking()
            .Where(p => p.UserId != me && !followed.Contains(p.UserId) && !suspended.Contains(p.UserId));

        IOrderedQueryable<ArtisanProfile> ordered;
        if (home is null)
        {
            ordered = candidates.OrderByDescending(p => p.IsVerified);
        }
        else
        {
            var (cityId, governorate, lat, lng) = (home.Id, home.Governorate, home.Latitude, home.Longitude);
            // Un degré de longitude est plus court qu'un degré de latitude : corrigé pour comparer les distances.
            var shrink = Math.Pow(Math.Cos(lat * Math.PI / 180), 2);
            ordered = candidates
                .OrderBy(p => p.User.CityId == cityId ? 0
                    : p.User.City == null ? 3
                    : p.User.City.Governorate == governorate ? 1 : 2)
                .ThenBy(p => p.User.City == null || p.User.City.Governorate == governorate ? 0
                    : (p.User.City.Latitude - lat) * (p.User.City.Latitude - lat)
                      + (p.User.City.Longitude - lng) * (p.User.City.Longitude - lng) * shrink)
                .ThenByDescending(p => p.IsVerified);
        }

        var list = await ordered
            .ThenByDescending(p => (p.AverageRating * p.ReviewsCount + PriorRating * PriorReviews) / (p.ReviewsCount + PriorReviews))
            .ThenBy(p => p.UserId)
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
