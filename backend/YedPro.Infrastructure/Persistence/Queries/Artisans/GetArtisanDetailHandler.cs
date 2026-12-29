using Microsoft.EntityFrameworkCore;
using YedPro.Application.Artisans.Queries;
using YedPro.Infrastructure.Persistence.Queries.Reviews;

namespace YedPro.Infrastructure.Persistence.Queries.Artisans;

/// <summary>Profil public d'un artisan : portfolio, avis, réalisations, abonnement, réactivité, droit à l'avis.</summary>
internal sealed class GetArtisanDetailHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<GetArtisanDetailQuery, ArtisanDetailDto>
{
    public async Task<Result<ArtisanDetailDto>> Handle(GetArtisanDetailQuery query, CancellationToken ct)
    {
        var id = query.ArtisanId;
        var me = query.ViewerId;
        // Profil invisible pour les personnes que l'artisan a bloquées.
        if (me is not null && await db.UserBlocks.AnyAsync(b => b.BlockerId == id && b.BlockedId == me, ct))
            return ArtisanErrors.NotFound;
        var blockedByMe = me is not null && await db.UserBlocks.AnyAsync(b => b.BlockerId == me && b.BlockedId == id, ct);

        var p = await db.ArtisanProfiles.AsNoTracking()
            .Include(x => x.User).ThenInclude(u => u.City)
            .Include(x => x.ArtisanTrades).ThenInclude(at => at.Trade)
            .FirstOrDefaultAsync(x => x.UserId == id, ct);
        if (p is null) return ArtisanErrors.NotFound;

        var portfolio = blockedByMe
            ? new List<PostDto>()
            : await PostProjection.ToDtosAsync(db,
                db.Posts.Where(po => po.AuthorId == id).OrderByDescending(po => po.CreatedAt).Take(60), me);

        var reviews = await db.Reviews.AsNoTracking()
            .Where(r => r.ArtisanId == id && !r.IsHidden)
            .Include(r => r.Client)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new ReviewDto(r.Id, r.ClientId, r.Client.FullName, r.Rating, r.Comment, r.CreatedAt)
            {
                IsVerified = r.IsVerified
            })
            .ToListAsync(ct);

        // Avis possible : devis accepté avec cet artisan et pas encore d'avis.
        var canReview = me is not null && me != id && !blockedByMe
            && !reviews.Any(r => r.ClientId == me)
            && !await db.Reviews.AnyAsync(r => r.ArtisanId == id && r.ClientId == me, ct)
            && await ReviewEligibilityQueries.EligibleQuoteAsync(db, me.Value, id, ct) is not null;

        // État d'abonnement : "suivi par moi" seulement si l'appelant est authentifié.
        var followersCount = await db.Follows.CountAsync(f => f.ArtisanId == id, ct);
        var isFollowedByMe = me != null
            && await db.Follows.AnyAsync(f => f.ArtisanId == id && f.FollowerId == me, ct);

        var response = await ResponseStats.MeasureAsync(db, id, clock.GetUtcNow().UtcDateTime, ct: ct);
        var beforeAfter = blockedByMe ? new List<PortfolioItemDto>() : await db.PortfolioItems.AsNoTracking()
            .Where(x => x.ArtisanId == id).OrderByDescending(x => x.CreatedAt).Take(30)
            .Select(x => new PortfolioItemDto(x.Id, x.Title, x.Description, x.BeforeUrl, x.AfterUrl, x.CreatedAt, x.MoreBefore, x.MoreAfter))
            .ToListAsync(ct);

        return new ArtisanDetailDto(
            p.UserId, p.User.FullName, p.User.AvatarUrl, p.Bio,
            p.User.City != null ? p.User.City.Name : null,
            p.YearsExperience, p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
            p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability, portfolio, reviews,
            isFollowedByMe, followersCount)
        {
            CanReview = canReview,
            CityId = p.User.CityId,
            BlockedByMe = blockedByMe,
            AcceptsUrgent = p.AcceptsUrgent,
            PhoneVerified = p.User.PhoneNumberConfirmed,
            ResponseTimeLabel = response.Label,
            FastResponder = response.Fast,
            BeforeAfter = beforeAfter
        };
    }
}
