using Microsoft.EntityFrameworkCore;
using YedPro.Application.Catalog;
using YedPro.Application.PublicPages;
using YedPro.Infrastructure.Persistence.Queries.Marketplace;

namespace YedPro.Infrastructure.Persistence.Queries.PublicPages;

internal static class PublicMedia
{
    private static readonly string[] Images = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
    private static readonly string[] Videos = [".mp4", ".webm", ".mov", ".ogg", ".m4v"];

    /// <summary>Première photo (une vidéo ne sert pas d'aperçu ; une adresse sans extension est une photo).</summary>
    public static string? FirstPhoto(IEnumerable<string> urls) => urls.FirstOrDefault(IsPhoto);

    private static bool IsPhoto(string url)
    {
        var path = url.Split('?')[0];
        return Images.Any(e => path.EndsWith(e, StringComparison.OrdinalIgnoreCase))
               || !Videos.Any(e => path.EndsWith(e, StringComparison.OrdinalIgnoreCase));
    }
}

internal sealed class PublicArtisanHandler(AppDbContext db) : IQueryHandler<PublicArtisanQuery, PublicArtisan>
{
    public async Task<Result<PublicArtisan>> Handle(PublicArtisanQuery query, CancellationToken ct)
    {
        var id = query.ArtisanId;
        var suspended = SocialRules.Suspended(db);
        var a = await db.ArtisanProfiles.AsNoTracking()
            .Where(p => p.UserId == id && !suspended.Contains(p.UserId))
            .Select(p => new
            {
                p.User.FullName, p.User.AvatarUrl, p.Bio,
                City = p.User.City != null ? p.User.City.Name : null,
                Governorate = p.User.City != null ? p.User.City.Governorate : null,
                Trades = p.ArtisanTrades.Select(t => t.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified
            }).FirstOrDefaultAsync(ct);
        if (a is null) return Error.NotFound();

        var media = await db.Posts.Where(p => p.AuthorId == id).OrderByDescending(p => p.CreatedAt).Take(10)
            .Select(p => p.Photos.OrderBy(ph => ph.SortOrder).Select(ph => ph.Url).ToArray()).ToListAsync(ct);
        var reviews = await db.Reviews.AsNoTracking()
            .Where(r => r.ArtisanId == id && !r.IsHidden && EF.Functions.DataLength(r.Comment) > 0)
            .OrderByDescending(r => r.CreatedAt).Take(5)
            .Select(r => new PublicReview(r.Rating, r.Comment!, r.CreatedAt)).ToListAsync(ct);

        return new PublicArtisan(id, a.FullName, a.AvatarUrl, a.Bio, a.City, a.Governorate, a.Trades,
            a.AverageRating, a.ReviewsCount, a.IsVerified, PublicMedia.FirstPhoto(media.SelectMany(m => m)), reviews);
    }
}

internal sealed class PublicPostHandler(AppDbContext db) : IQueryHandler<PublicPostQuery, PublicPost>
{
    public async Task<Result<PublicPost>> Handle(PublicPostQuery query, CancellationToken ct)
    {
        var p = await PostProjection.Visible(db, null).AsNoTracking().Where(x => x.Id == query.PostId)
            .Select(x => new
            {
                x.Id, x.AuthorId, x.Author.FullName, x.Author.AvatarUrl, x.Description,
                Trade = x.Trade.Name, City = x.City.Name, x.CreatedAt,
                Media = x.Photos.OrderBy(ph => ph.SortOrder).Select(ph => ph.Url).ToArray()
            }).FirstOrDefaultAsync(ct);
        if (p is null) return Error.NotFound();
        return new PublicPost(p.Id, p.AuthorId, p.FullName, p.AvatarUrl, Mentions.ToPlainText(p.Description),
            p.Trade, p.City, PublicMedia.FirstPhoto(p.Media), p.CreatedAt);
    }
}

internal sealed class PublicListingHandler(AppDbContext db) : IQueryHandler<PublicListingQuery, PublicListing>
{
    public async Task<Result<PublicListing>> Handle(PublicListingQuery query, CancellationToken ct)
    {
        var l = await ListingProjection.Visible(db, null).Where(x => x.Id == query.ListingId)
            .Select(x => new { x.Id, x.Title, x.Price, City = x.City.Name, x.Description, x.Photos, x.Status }).FirstOrDefaultAsync(ct);
        if (l is null) return Error.NotFound();
        return new PublicListing(l.Id, l.Title, l.Price, l.City, l.Description, l.Photos.FirstOrDefault(), l.Status == ListingStatus.Sold);
    }
}

internal sealed class PublicTradeHandler(AppDbContext db) : IQueryHandler<PublicTradeQuery, PublicTrade>
{
    private const int Shown = 30;

    public async Task<Result<PublicTrade>> Handle(PublicTradeQuery query, CancellationToken ct)
    {
        var trades = await db.Trades.AsNoTracking().Where(t => !t.IsArchived).Select(t => new { t.Id, t.Name }).ToListAsync(ct);
        var trade = trades.FirstOrDefault(t => Slug.Of(t.Name) == query.TradeSlug);
        if (trade is null) return Error.NotFound();
        string? governorate = null;
        if (query.GovernorateSlug is { } slug)
        {
            governorate = TunisianPlaces.Governorates.FirstOrDefault(g => Slug.Of(g.Name) == slug)?.Name;
            if (governorate is null) return Error.NotFound();
        }

        var suspended = SocialRules.Suspended(db);
        var everywhere = db.ArtisanProfiles.AsNoTracking()
            .Where(p => !suspended.Contains(p.UserId) && p.ArtisanTrades.Any(t => t.TradeId == trade.Id));
        var here = governorate is null ? everywhere : everywhere.Where(p => p.User.City!.Governorate == governorate);

        var total = await here.CountAsync(ct);
        var artisans = await here
            .OrderByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating).ThenByDescending(p => p.ReviewsCount).ThenBy(p => p.UserId)
            .Take(Shown)
            .Select(p => new PublicTradeArtisan(p.UserId, p.User.FullName, p.User.City != null ? p.User.City.Name : null,
                p.AverageRating, p.ReviewsCount, p.IsVerified))
            .ToListAsync(ct);
        var governorates = await everywhere.Where(p => p.User.City != null)
            .Select(p => p.User.City!.Governorate).Distinct().OrderBy(g => g).ToListAsync(ct);
        return new PublicTrade(trade.Name, governorate, total, artisans, governorates);
    }
}

internal sealed class SitemapHandler(AppDbContext db) : IQueryHandler<SitemapQuery, IReadOnlyList<SitemapEntry>>
{
    /// <summary>Un plan de site contient 50 000 adresses au plus : au-delà, les publications les plus anciennes sont omises.</summary>
    private const int Max = 50_000;

    public async Task<Result<IReadOnlyList<SitemapEntry>>> Handle(SitemapQuery query, CancellationToken ct)
    {
        var suspended = SocialRules.Suspended(db);
        var artisans = db.ArtisanProfiles.Where(p => !suspended.Contains(p.UserId));

        // Seulement les couples métier / gouvernorat où il y a quelqu'un : pas de page vide dans le plan.
        var covered = await artisans.Where(p => p.User.City != null)
            .SelectMany(p => p.ArtisanTrades.Where(t => !t.Trade.IsArchived), (p, t) => new { t.Trade.Name, p.User.City!.Governorate })
            .Distinct().ToListAsync(ct);

        var entries = new List<SitemapEntry> { new("/feed"), new("/search"), new("/marketplace") };
        entries.AddRange(covered.Select(c => c.Name).Distinct().Order().Select(t => new SitemapEntry(PublicPaths.Trade(t))));
        entries.AddRange(covered.OrderBy(c => c.Name).ThenBy(c => c.Governorate)
            .Select(c => new SitemapEntry(PublicPaths.Trade(c.Name, c.Governorate))));

        var artisanIds = await artisans.OrderByDescending(p => p.ReviewsCount).ThenBy(p => p.UserId)
            .Take(Max - entries.Count).Select(p => p.UserId).ToListAsync(ct);
        entries.AddRange(artisanIds.Select(id => new SitemapEntry(PublicPaths.Artisan(id))));

        var listings = await ListingProjection.Visible(db, null).Where(l => l.Status != ListingStatus.Sold)
            .OrderByDescending(l => l.CreatedAt).Take(Max - entries.Count).Select(l => new { l.Id, l.CreatedAt }).ToListAsync(ct);
        entries.AddRange(listings.Select(l => new SitemapEntry(PublicPaths.Listing(l.Id), l.CreatedAt)));

        // Un partage n'a pas de contenu propre : seule la publication d'origine est listée.
        var posts = await PostProjection.Visible(db, null).Where(p => p.SharedPostId == null)
            .OrderByDescending(p => p.CreatedAt).Take(Max - entries.Count)
            .Select(p => new { p.Id, p.CreatedAt }).ToListAsync(ct);
        entries.AddRange(posts.Select(p => new SitemapEntry(PublicPaths.Post(p.Id), p.CreatedAt)));
        return entries;
    }
}
