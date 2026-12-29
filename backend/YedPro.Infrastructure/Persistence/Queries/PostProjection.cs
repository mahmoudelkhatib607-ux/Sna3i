using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries;

/// <summary>Projection commune des publications (fil, lien permanent, enregistrements, profil).</summary>
public static class PostProjection
{
    /// <summary>Publications visibles par l'utilisateur : hors auteurs suspendus ou bloqués (dans les deux sens).</summary>
    public static IQueryable<Post> Visible(AppDbContext db, Guid? me)
    {
        var suspended = SocialRules.Suspended(db);
        var q = db.Posts.Where(p => !suspended.Contains(p.AuthorId));
        if (me is { } id)
        {
            var blocked = SocialRules.BlockedWith(db, id);
            q = q.Where(p => !blocked.Contains(p.AuthorId));
        }
        return q;
    }

    /// <summary>
    /// Supprime une publication. Ses partages sans texte sont supprimés, ceux avec texte
    /// sont gardés sans l'original ; le compteur de partages de l'original est mis à jour.
    /// </summary>
    public static async Task DeleteAsync(AppDbContext db, Post post)
    {
        var id = post.Id;
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Posts.Where(p => p.SharedPostId == id && EF.Functions.DataLength(p.Description) == 0).ExecuteDeleteAsync();
        await db.Posts.Where(p => p.SharedPostId == id)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.SharedPostId, (Guid?)null));
        if (post.SharedPostId is { } oid)
            await db.Posts.Where(p => p.Id == oid && p.SharesCount > 0)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.SharesCount, p => p.SharesCount - 1));
        db.Posts.Remove(post);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    private sealed record PostRow(
        Guid Id, Guid AuthorId, string AuthorName, string? AuthorAvatarUrl, bool AuthorVerified,
        string Description, string Trade, string City, DateTime CreatedAt,
        int LikesCount, int CommentsCount, int SharesCount,
        ReactionType? MyReaction, bool SavedByMe, string[] Photos, string? Background, Guid? SharedPostId);

    public static async Task<List<PostDto>> ToDtosAsync(AppDbContext db, IQueryable<Post> query, Guid? me)
    {
        var rows = await query.Select(p => new PostRow(
                p.Id, p.AuthorId, p.Author.FullName, p.Author.AvatarUrl,
                p.Author.ArtisanProfile != null && p.Author.ArtisanProfile.IsVerified,
                p.Description, p.Trade.Name, p.City.Name, p.CreatedAt,
                p.LikesCount, p.CommentsCount, p.SharesCount,
                p.Likes.Where(l => l.UserId == me).Select(l => (ReactionType?)l.Reaction).FirstOrDefault(),
                db.SavedPosts.Any(s => s.PostId == p.Id && s.UserId == me),
                p.Photos.OrderBy(ph => ph.SortOrder).Select(ph => ph.Url).ToArray(),
                p.Background, p.SharedPostId))
            .ToListAsync();
        if (rows.Count == 0) return new List<PostDto>();

        var top = await TopReactionsAsync(db, rows.Select(r => r.Id).ToList());

        // Publications d'origine des partages (absentes si l'auteur est bloqué).
        var sharedIds = rows.Where(r => r.SharedPostId != null).Select(r => r.SharedPostId!.Value).Distinct().ToList();
        var shared = sharedIds.Count == 0
            ? new Dictionary<Guid, SharedPostDto>()
            : await Visible(db, me).Where(p => sharedIds.Contains(p.Id))
                .Select(p => new SharedPostDto(
                    p.Id, p.AuthorId, p.Author.FullName, p.Author.AvatarUrl,
                    p.Author.ArtisanProfile != null && p.Author.ArtisanProfile.IsVerified,
                    p.Description, p.Trade.Name, p.City.Name, p.CreatedAt,
                    p.Photos.OrderBy(ph => ph.SortOrder).Select(ph => ph.Url).ToArray(),
                    p.Background))
                .ToDictionaryAsync(p => p.Id);

        return rows.Select(r => new PostDto(
            r.Id, r.AuthorId, r.AuthorName, r.AuthorAvatarUrl, r.AuthorVerified,
            r.Description, r.Trade, r.City, r.CreatedAt,
            r.LikesCount, r.CommentsCount, r.MyReaction != null, r.Photos, r.Background)
        {
            SharesCount = r.SharesCount,
            MyReaction = r.MyReaction,
            SavedByMe = r.SavedByMe,
            TopReactions = top.TryGetValue(r.Id, out var t) ? t : Array.Empty<ReactionType>(),
            SharedPost = r.SharedPostId is { } sid && shared.TryGetValue(sid, out var sp) ? sp : null
        }).ToList();
    }

    /// <summary>Les 3 réactions les plus fréquentes par publication.</summary>
    public static async Task<Dictionary<Guid, ReactionType[]>> TopReactionsAsync(AppDbContext db, IList<Guid> postIds)
    {
        var counts = await db.PostLikes.Where(l => postIds.Contains(l.PostId))
            .GroupBy(l => new { l.PostId, l.Reaction })
            .Select(g => new { g.Key.PostId, g.Key.Reaction, N = g.Count() })
            .ToListAsync();
        return counts.GroupBy(c => c.PostId).ToDictionary(
            g => g.Key,
            g => g.OrderByDescending(c => c.N).ThenBy(c => c.Reaction).Take(3).Select(c => c.Reaction).ToArray());
    }
}
