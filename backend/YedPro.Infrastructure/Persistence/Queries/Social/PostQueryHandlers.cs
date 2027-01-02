using Microsoft.EntityFrameworkCore;
using YedPro.Application.Social.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Social;

internal sealed class GetFeedHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetFeedQuery, IReadOnlyList<PostDto>>
{
    /// <summary>Durée pendant laquelle une publication proche du lecteur passe devant les autres.</summary>
    private const int PriorityDays = 3;

    /// <summary>Publications récentes classées au plus (les dernières parues) ; au-delà, l'ordre des dates.</summary>
    private const int MaxRanked = 500;

    public async Task<Result<IReadOnlyList<PostDto>>> Handle(GetFeedQuery query, CancellationToken ct)
    {
        var me = query.ViewerId;
        var tradeId = query.TradeId;
        var cityId = query.CityId;
        var size = Math.Clamp(query.Size, 1, 50);
        var posts = PostProjection.Visible(db, me);
        if (me is not null)
            posts = posts.Where(p => !db.HiddenPosts.Any(h => h.PostId == p.Id && h.UserId == me));
        if (tradeId is not null) posts = posts.Where(p => p.TradeId == tradeId);
        if (cityId is not null) posts = posts.Where(p => p.CityId == cityId);
        else if (!string.IsNullOrWhiteSpace(query.Governorate)) posts = posts.Where(p => p.City.Governorate == query.Governorate);

        if (!string.IsNullOrWhiteSpace(query.Hashtag))
        {
            if (Hashtags.Normalize(query.Hashtag) is not { } tag) return Result.Success<IReadOnlyList<PostDto>>([]);
            posts = posts.Where(p => p.Hashtags.Any(h => h.Tag == tag));
        }

        var offset = (Math.Max(query.Page, 1) - 1) * size;
        var byDate = posts.OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id);

        // Un visiteur et la page d'un hashtag gardent l'ordre des dates.
        if (me is not { } reader || !string.IsNullOrWhiteSpace(query.Hashtag))
            return Result.Success<IReadOnlyList<PostDto>>(await PostProjection.ToDtosAsync(db, byDate.Skip(offset).Take(size), me));

        // Les publications classées sont les premières par date : la suite du fil reprend juste après elles.
        var ranked = await RankRecentAsync(byDate, reader, ct);
        var ids = ranked.Skip(offset).Take(size).ToList();
        if (ids.Count < size)
            ids.AddRange(await byDate.Skip(Math.Max(offset, ranked.Count)).Take(size - ids.Count).Select(p => p.Id).ToListAsync(ct));

        var dtos = await PostProjection.ToDtosAsync(db, db.Posts.Where(p => ids.Contains(p.Id)), me);
        return Result.Success<IReadOnlyList<PostDto>>(dtos.OrderBy(d => ids.IndexOf(d.Id)).ToList());
    }

    /// <summary>Publications récentes dans l'ordre du fil de ce lecteur (<see cref="FeedOrder"/>).</summary>
    private async Task<IReadOnlyList<Guid>> RankRecentAsync(IQueryable<Post> byDate, Guid me, CancellationToken ct)
    {
        var home = await db.Users.Where(u => u.Id == me && u.City != null)
            .Select(u => new { u.City!.Id, u.City.Governorate }).FirstOrDefaultAsync(ct);
        var homeCityId = home?.Id;
        var homeGovernorate = home?.Governorate;
        var since = clock.GetUtcNow().UtcDateTime.AddDays(-PriorityDays);

        var recent = await byDate.Where(p => p.CreatedAt >= since).Take(MaxRanked)
            .Select(p => new FeedCandidate(p.Id, p.AuthorId,
                p.AuthorId == me || db.Follows.Any(f => f.FollowerId == me && f.ArtisanId == p.AuthorId) ? FeedProximity.Followed
                : p.CityId == homeCityId ? FeedProximity.City
                : p.City.Governorate == homeGovernorate ? FeedProximity.Governorate : FeedProximity.Elsewhere))
            .ToListAsync(ct);
        return FeedOrder.Arrange(recent);
    }
}

internal sealed class GetPostHandler(AppDbContext db) : IQueryHandler<GetPostQuery, PostDto>
{
    public async Task<Result<PostDto>> Handle(GetPostQuery query, CancellationToken ct)
    {
        var me = query.ViewerId;
        var id = query.PostId;
        var list = await PostProjection.ToDtosAsync(db, PostProjection.Visible(db, me).Where(p => p.Id == id), me);
        if (list.Count == 0) return SocialErrors.PostNotFound;
        return list[0];
    }
}

internal sealed class GetSavedPostsHandler(AppDbContext db) : IQueryHandler<GetSavedPostsQuery, IReadOnlyList<PostDto>>
{
    public async Task<Result<IReadOnlyList<PostDto>>> Handle(GetSavedPostsQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var size = Math.Clamp(query.Size, 1, 50);
        var ids = await db.SavedPosts.Where(s => s.UserId == me)
            .OrderByDescending(s => s.CreatedAt)
            .Skip((Math.Max(query.Page, 1) - 1) * size).Take(size)
            .Select(s => s.PostId).ToListAsync(ct);
        var dtos = await PostProjection.ToDtosAsync(db, PostProjection.Visible(db, me).Where(p => ids.Contains(p.Id)), me);
        // Ordre des enregistrements (le plus récent d'abord).
        return Result.Success<IReadOnlyList<PostDto>>(dtos.OrderBy(d => ids.IndexOf(d.Id)).ToList());
    }
}

internal sealed class GetPostCommentsHandler(AppDbContext db) : IQueryHandler<GetPostCommentsQuery, IReadOnlyList<CommentDto>>
{
    public async Task<Result<IReadOnlyList<CommentDto>>> Handle(GetPostCommentsQuery query, CancellationToken ct)
    {
        var me = query.ViewerId;
        var id = query.PostId;
        var comments = db.PostComments.AsNoTracking().Where(c => c.PostId == id);
        if (me is { } m)
        {
            var blocked = SocialRules.BlockedWith(db, m);
            comments = comments.Where(c => !blocked.Contains(c.UserId) && (c.Parent == null || !blocked.Contains(c.Parent.UserId)));
        }
        var list = await comments.OrderBy(c => c.CreatedAt)
            .Select(c => new CommentDto(c.Id, c.UserId, c.User.FullName, c.Body, c.CreatedAt)
            {
                UserAvatarUrl = c.User.AvatarUrl,
                ParentId = c.ParentId
            })
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<CommentDto>>(list);
    }
}

internal sealed class GetPostTopReactionsHandler(AppDbContext db) : IQueryHandler<GetPostTopReactionsQuery, ReactionType[]>
{
    public async Task<Result<ReactionType[]>> Handle(GetPostTopReactionsQuery query, CancellationToken ct)
    {
        var top = await PostProjection.TopReactionsAsync(db, new[] { query.PostId });
        return top.TryGetValue(query.PostId, out var reactions) ? reactions : Array.Empty<ReactionType>();
    }
}

internal sealed class CheckPostAuthorHandler(AppDbContext db) : IQueryHandler<CheckPostAuthorQuery, Unit>
{
    public async Task<Result<Unit>> Handle(CheckPostAuthorQuery query, CancellationToken ct)
    {
        var authorId = await db.Posts.AsNoTracking().Where(p => p.Id == query.PostId)
            .Select(p => (Guid?)p.AuthorId).FirstOrDefaultAsync(ct);
        if (authorId is null) return SocialErrors.PostNotFound;
        if (authorId != query.UserId) return SocialErrors.NotAllowed;
        return Unit.Value;
    }
}
