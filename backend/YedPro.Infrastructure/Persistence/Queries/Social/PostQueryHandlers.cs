using Microsoft.EntityFrameworkCore;
using YedPro.Application.Social.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Social;

internal sealed class GetFeedHandler(AppDbContext db) : IQueryHandler<GetFeedQuery, IReadOnlyList<PostDto>>
{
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

        var dtos = await PostProjection.ToDtosAsync(db, posts
            .OrderByDescending(p => p.CreatedAt)
            .Skip((Math.Max(query.Page, 1) - 1) * size).Take(size), me);
        return Result.Success<IReadOnlyList<PostDto>>(dtos);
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
