using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetAdminUserSheetHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetAdminUserSheetQuery, AdminUserSheetDto>
{
    /// <summary>Les plus récents de chaque liste ; les compteurs portent sur tout.</summary>
    private const int ListSize = 30;

    public async Task<Result<AdminUserSheetDto>> Handle(GetAdminUserSheetQuery query, CancellationToken ct)
    {
        var id = query.UserId;
        var user = (await AdminUserProjection.ToDtosAsync(db, db.Users.AsNoTracking().Where(u => u.Id == id), clock.GetUtcNow(), ct)).SingleOrDefault();
        if (user is null) return Error.NotFound();
        var profile = await db.ArtisanProfiles.AsNoTracking().Where(p => p.UserId == id)
            .Select(p => new { p.IsVerified, p.AverageRating, p.ReviewsCount, Trades = p.ArtisanTrades.Select(t => t.Trade.Name).ToArray() })
            .FirstOrDefaultAsync(ct);

        var posts = db.Posts.AsNoTracking().Where(p => p.AuthorId == id);
        var listings = db.Listings.Where(l => l.SellerId == id);
        var quotes = profile is not null
            ? db.Quotes.AsNoTracking().Where(q => q.ArtisanId == id)
            : db.Quotes.AsNoTracking().Where(q => q.Conversation.ClientId == id);
        var reports = db.Reports.AsNoTracking().Where(r =>
            (r.TargetType == ReportTargetType.User && r.TargetId == id)
            || (r.TargetType == ReportTargetType.Post && db.Posts.Any(p => p.Id == r.TargetId && p.AuthorId == id))
            || (r.TargetType == ReportTargetType.Comment && db.PostComments.Any(c => c.Id == r.TargetId && c.UserId == id))
            || (r.TargetType == ReportTargetType.Listing && db.Listings.Any(l => l.Id == r.TargetId && l.SellerId == id))
            || (r.TargetType == ReportTargetType.JobRequest && db.JobRequests.Any(j => j.Id == r.TargetId && j.ClientId == id))
            || (r.TargetType == ReportTargetType.Story && db.Stories.Any(s => s.Id == r.TargetId && s.AuthorId == id)));

        var reportRows = await reports.OrderBy(r => r.Status).ThenByDescending(r => r.CreatedAt).Take(ListSize)
            .Select(r => new
            {
                Report = r, Reporter = r.Reporter != null ? r.Reporter.FullName : null,
                Excerpt = r.TargetType == ReportTargetType.Post ? db.Posts.Where(p => p.Id == r.TargetId).Select(p => p.Description).FirstOrDefault()
                    : r.TargetType == ReportTargetType.Comment ? db.PostComments.Where(c => c.Id == r.TargetId).Select(c => c.Body).FirstOrDefault()
                    : r.TargetType == ReportTargetType.Listing ? db.Listings.Where(l => l.Id == r.TargetId).Select(l => l.Title).FirstOrDefault()
                    : r.TargetType == ReportTargetType.JobRequest ? db.JobRequests.Where(j => j.Id == r.TargetId).Select(j => j.Title).FirstOrDefault()
                    : r.TargetType == ReportTargetType.Story ? db.Stories.Where(s => s.Id == r.TargetId).Select(s => s.Caption).FirstOrDefault()
                    : null
            }).ToListAsync(ct);
        var postRows = await posts.OrderByDescending(p => p.CreatedAt).Take(ListSize)
            .Select(p => new AdminUserPostDto(p.Id, p.Description, p.Photos.Select(f => f.Url).FirstOrDefault(), p.CreatedAt, p.LikesCount, p.CommentsCount))
            .ToListAsync(ct);
        var reviews = await db.Reviews.AsNoTracking().Where(r => r.ArtisanId == id).OrderByDescending(r => r.IsReported && !r.IsHidden)
            .ThenByDescending(r => r.CreatedAt).Take(ListSize)
            .Select(r => new AdminUserReviewDto(r.Id, r.Client.FullName, r.Rating, r.Comment, r.CreatedAt, r.IsHidden, r.IsReported))
            .ToListAsync(ct);
        var isArtisan = profile is not null;
        var quoteRows = await quotes.OrderByDescending(q => q.CreatedAt).Take(ListSize)
            .Select(q => new AdminUserQuoteDto(q.Id, q.Title, q.Total, q.Status, q.CreatedAt,
                isArtisan ? q.Conversation.Client.FullName : q.Artisan.FullName)).ToListAsync(ct);

        return new AdminUserSheetDto(user, profile?.IsVerified ?? false, profile?.Trades ?? [], profile?.AverageRating ?? 0,
            profile?.ReviewsCount ?? 0, await posts.CountAsync(ct), await listings.CountAsync(ct), await quotes.CountAsync(ct),
            await quotes.CountAsync(q => q.Status == QuoteStatus.Accepted || q.Status == QuoteStatus.InProgress || q.Status == QuoteStatus.Completed, ct),
            await db.JobRequests.CountAsync(j => j.ClientId == id, ct), await reports.CountAsync(r => r.Status == ReportStatus.Open, ct),
            reportRows.Select(r => new AdminUserReportDto(r.Report.Id, r.Report.TargetType, r.Report.TargetId, r.Report.Reason, r.Report.Details,
                r.Report.CreatedAt, r.Report.Status, r.Reporter, Short(r.Excerpt))).ToList(),
            postRows.Select(p => p with { Text = Short(p.Text) ?? "" }).ToList(),
            await AdminListingProjection.ToDtosAsync(db, listings.OrderByDescending(l => l.CreatedAt).Take(ListSize), ct),
            reviews, quoteRows,
            await GetAdminActionsHandler.ToDtosAsync(
                db.AdminActions.AsNoTracking().Where(a => a.UserId == id).OrderByDescending(a => a.CreatedAt).Take(ListSize), ct));
    }

    private static string? Short(string? text)
    {
        if (text is null) return null;
        text = SocialRules.Plain(text);
        return text.Length > 200 ? text[..200] + "…" : text;
    }
}
