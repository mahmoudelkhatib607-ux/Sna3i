using Microsoft.EntityFrameworkCore;
using YedPro.Application.Social.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Social;

internal sealed class GetHashtagsHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetHashtagsQuery, IReadOnlyList<HashtagDto>>
{
    private const int MaxResults = 8;
    private static readonly TimeSpan PopularWindow = TimeSpan.FromDays(90);

    public async Task<Result<IReadOnlyList<HashtagDto>>> Handle(GetHashtagsQuery query, CancellationToken ct)
    {
        var posts = PostProjection.Visible(db, query.ViewerId);
        string? prefix = null;
        if (string.IsNullOrWhiteSpace(query.Search))
        {
            var since = clock.GetUtcNow().UtcDateTime - PopularWindow;
            posts = posts.Where(p => p.CreatedAt >= since);
        }
        else
        {
            prefix = Hashtags.Normalize(query.Search);
            if (prefix is null) return Result.Success<IReadOnlyList<HashtagDto>>([]);
        }

        var used = posts.SelectMany(p => p.Hashtags, (p, h) => new { h.Tag, h.Label, p.AuthorId });
        if (prefix is not null) used = used.Where(x => x.Tag.StartsWith(prefix));

        var list = await used
            .GroupBy(x => x.Tag)
            .Select(g => new
            {
                Tag = g.Key,
                Posts = g.Count(),
                Authors = g.Select(x => x.AuthorId).Distinct().Count()
            })
            .OrderByDescending(x => x.Authors).ThenByDescending(x => x.Posts).ThenBy(x => x.Tag)
            .Take(MaxResults)
            .ToListAsync(ct);
        var labels = await HashtagLabels.MostUsedAsync(posts, list.Select(x => x.Tag).ToList(), ct);
        return Result.Success<IReadOnlyList<HashtagDto>>(
            list.Select(x => new HashtagDto(x.Tag, labels.GetValueOrDefault(x.Tag, x.Tag), x.Posts)).ToList());
    }
}

internal static class HashtagLabels
{
    /// <summary>Façon d'écrire chaque hashtag : la plus fréquente (« SalleDeBain » ou « salledebain »).</summary>
    public static async Task<Dictionary<string, string>> MostUsedAsync(IQueryable<Post> posts, IReadOnlyCollection<string> tags, CancellationToken ct)
    {
        var counts = await posts.SelectMany(p => p.Hashtags).Where(h => tags.Contains(h.Tag))
            .GroupBy(h => new { h.Tag, h.Label })
            .Select(g => new { g.Key.Tag, g.Key.Label, N = g.Count() })
            .ToListAsync(ct);
        return counts.GroupBy(c => c.Tag).ToDictionary(g => g.Key,
            g => g.OrderByDescending(c => c.N).ThenBy(c => c.Label, StringComparer.Ordinal).First().Label);
    }
}

internal sealed class GetHashtagHandler(AppDbContext db) : IQueryHandler<GetHashtagQuery, HashtagDto>
{
    public async Task<Result<HashtagDto>> Handle(GetHashtagQuery query, CancellationToken ct)
    {
        if (Hashtags.Normalize(query.Hashtag) is not { } tag) return SocialErrors.HashtagNotFound;

        var posts = PostProjection.Visible(db, query.ViewerId).Where(p => p.Hashtags.Any(h => h.Tag == tag));
        var labels = await HashtagLabels.MostUsedAsync(posts, [tag], ct);
        return new HashtagDto(tag, labels.GetValueOrDefault(tag, query.Hashtag.Trim().TrimStart('#')), await posts.CountAsync(ct));
    }
}
