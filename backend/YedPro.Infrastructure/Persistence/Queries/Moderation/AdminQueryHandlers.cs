using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetPendingArtisansHandler(AppDbContext db)
    : IQueryHandler<GetPendingArtisansQuery, IReadOnlyList<ArtisanCardDto>>
{
    public async Task<Result<IReadOnlyList<ArtisanCardDto>>> Handle(GetPendingArtisansQuery query, CancellationToken ct)
    {
        var artisans = await db.ArtisanProfiles.AsNoTracking().Where(p => !p.IsVerified)
            .Include(p => p.User).ThenInclude(u => u.City)
            .Include(p => p.ArtisanTrades).ThenInclude(at => at.Trade)
            .Select(p => new ArtisanCardDto(
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                p.User.City != null ? p.User.City.Name : null,
                p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<ArtisanCardDto>>(artisans);
    }
}

internal sealed class GetVerificationQueueHandler(AppDbContext db)
    : IQueryHandler<GetVerificationQueueQuery, IReadOnlyList<VerificationQueueItemDto>>
{
    public async Task<Result<IReadOnlyList<VerificationQueueItemDto>>> Handle(GetVerificationQueueQuery query, CancellationToken ct)
    {
        var rows = await db.ArtisanProfiles.AsNoTracking()
            .Where(p => !p.IsVerified && (p.User.PhoneNumberConfirmed || db.VerificationDocuments.Any(d => d.UserId == p.UserId)))
            .Select(p => new
            {
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                City = p.User.City != null ? p.User.City.Name : null,
                Trades = p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.User.PhoneNumber, p.User.PhoneNumberConfirmed, p.User.CreatedAt
            })
            .Take(200).ToListAsync(ct);
        var ids = rows.Select(r => r.UserId).ToList();
        var docs = await db.VerificationDocuments.AsNoTracking().Where(d => ids.Contains(d.UserId))
            .OrderBy(d => d.Type).ThenByDescending(d => d.UploadedAt).ToListAsync(ct);

        // Les dossiers les plus complets d'abord (pièces en attente + téléphone confirmé), puis les plus anciens.
        var queue = rows
            .Select(r => new VerificationQueueItemDto(r.UserId, r.FullName, r.AvatarUrl, r.City, r.Trades,
                r.PhoneNumber, r.PhoneNumberConfirmed, r.CreatedAt,
                docs.Where(d => d.UserId == r.UserId).Select(d => new VerificationDocumentDto(
                    d.Id, d.Type, d.Status, d.OriginalName, d.ContentType, d.Size, d.UploadedAt, d.ReviewNote)).ToList()))
            .OrderByDescending(x => x.Documents.Count(d => d.Status == DocumentStatus.Pending) + (x.PhoneConfirmed ? 1 : 0))
            .ThenBy(x => x.CreatedAt)
            .ToList();
        return Result.Success<IReadOnlyList<VerificationQueueItemDto>>(queue);
    }
}

internal sealed class GetReportedReviewsHandler(AppDbContext db)
    : IQueryHandler<GetReportedReviewsQuery, IReadOnlyList<ReportedReviewDto>>
{
    public async Task<Result<IReadOnlyList<ReportedReviewDto>>> Handle(GetReportedReviewsQuery query, CancellationToken ct)
    {
        var reviews = await db.Reviews.AsNoTracking().Where(r => r.IsReported && !r.IsHidden)
            .Include(r => r.Client)
            .Select(r => new ReportedReviewDto(r.Id, r.ArtisanId, r.Client.FullName, r.Rating, r.Comment, r.CreatedAt))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<ReportedReviewDto>>(reviews);
    }
}

internal sealed class GetOpenReportsHandler(AppDbContext db)
    : IQueryHandler<GetOpenReportsQuery, IReadOnlyList<ReportAdminDto>>
{
    public async Task<Result<IReadOnlyList<ReportAdminDto>>> Handle(GetOpenReportsQuery query, CancellationToken ct)
    {
        var open = await db.Reports.AsNoTracking().Where(r => r.Status == ReportStatus.Open)
            .OrderByDescending(r => r.CreatedAt).Take(200)
            .Select(r => new { r.Id, r.TargetType, r.TargetId, r.Reason, r.Details, r.CreatedAt, r.ReporterId, ReporterName = r.Reporter != null ? r.Reporter.FullName : null })
            .ToListAsync(ct);
        if (open.Count == 0) return Result.Success<IReadOnlyList<ReportAdminDto>>(Array.Empty<ReportAdminDto>());

        var ids = open.Select(r => r.TargetId).Distinct().ToList();
        var posts = await db.Posts.AsNoTracking().Where(p => ids.Contains(p.Id))
            .Select(p => new { p.Id, p.AuthorId, Name = p.Author.FullName, Text = p.Description }).ToDictionaryAsync(p => p.Id, ct);
        var comments = await db.PostComments.AsNoTracking().Where(c => ids.Contains(c.Id))
            .Select(c => new { c.Id, AuthorId = c.UserId, Name = c.User.FullName, Text = c.Body }).ToDictionaryAsync(c => c.Id, ct);
        var listings = await db.Listings.AsNoTracking().Where(l => ids.Contains(l.Id))
            .Select(l => new { l.Id, l.SellerId, Name = l.Seller.FullName, Text = l.Title }).ToDictionaryAsync(l => l.Id, ct);
        var jobs = await db.JobRequests.AsNoTracking().Where(j => ids.Contains(j.Id))
            .Select(j => new { j.Id, j.ClientId, Name = j.Client.FullName, Text = j.Title + " — " + j.Description }).ToDictionaryAsync(j => j.Id, ct);
        var stories = await db.Stories.AsNoTracking().Where(s => ids.Contains(s.Id))
            .Select(s => new { s.Id, s.AuthorId, Name = s.Author.FullName, Text = s.Caption }).ToDictionaryAsync(s => s.Id, ct);
        var users = await db.Users.AsNoTracking().Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, u.FullName }).ToDictionaryAsync(u => u.Id, ct);
        var counts = open.GroupBy(r => (r.TargetType, r.TargetId)).ToDictionary(g => g.Key, g => g.Count());

        static string? Cut(string? s) => s is null ? null : (s = SocialRules.Plain(s)).Length > 200 ? s[..200] + "…" : s;

        var reports = open.Select(r =>
        {
            (Guid? uid, string? uname, string? text) target = r.TargetType switch
            {
                ReportTargetType.Post when posts.TryGetValue(r.TargetId, out var p) => (p.AuthorId, p.Name, Cut(p.Text)),
                ReportTargetType.Comment when comments.TryGetValue(r.TargetId, out var c) => (c.AuthorId, c.Name, Cut(c.Text)),
                ReportTargetType.Listing when listings.TryGetValue(r.TargetId, out var l) => (l.SellerId, l.Name, Cut(l.Text)),
                ReportTargetType.JobRequest when jobs.TryGetValue(r.TargetId, out var j) => (j.ClientId, j.Name, Cut(j.Text)),
                ReportTargetType.Story when stories.TryGetValue(r.TargetId, out var s) => (s.AuthorId, s.Name, Cut(s.Text)),
                ReportTargetType.User when users.TryGetValue(r.TargetId, out var u) => (u.Id, u.FullName, null),
                _ => (null, null, "(contenu déjà supprimé)")
            };
            return new ReportAdminDto(r.Id, r.TargetType, r.TargetId, r.Reason, r.Details, r.CreatedAt,
                r.ReporterId, r.ReporterName, target.uid, target.uname, target.text, counts[(r.TargetType, r.TargetId)]);
        }).ToList();
        return Result.Success<IReadOnlyList<ReportAdminDto>>(reports);
    }
}

/// <summary>Compteurs du tableau de bord, calculés l'un après l'autre (même ordre que les champs).</summary>
internal sealed class GetAdminStatsHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetAdminStatsQuery, AdminStatsDto>
{
    public async Task<Result<AdminStatsDto>> Handle(GetAdminStatsQuery query, CancellationToken ct)
    {
        var users = await db.Users.CountAsync(ct);
        var artisans = await db.ArtisanProfiles.CountAsync(ct);
        var verified = await db.ArtisanProfiles.CountAsync(p => p.IsVerified, ct);
        var posts = await db.Posts.CountAsync(ct);
        var conversations = await db.Conversations.CountAsync(ct);
        var quotes = await db.Quotes.CountAsync(ct);
        var acceptedQuotes = await db.Quotes.CountAsync(q => q.Status == QuoteStatus.Accepted, ct);
        var reviews = await db.Reviews.CountAsync(ct);
        var openReports = await db.Reports.CountAsync(r => r.Status == ReportStatus.Open, ct);
        var pendingVerifications = await db.ArtisanProfiles.CountAsync(p => !p.IsVerified
            && db.VerificationDocuments.Any(d => d.UserId == p.UserId && d.Status == DocumentStatus.Pending), ct);
        var openJobRequests = await db.JobRequests.CountAsync(j => j.Status == JobRequestStatus.Open, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        var upcomingAppointments = await db.Appointments.CountAsync(a => a.Status == AppointmentStatus.Confirmed && a.StartAt > now, ct);

        return new AdminStatsDto(users, artisans, verified, posts, conversations, quotes, acceptedQuotes, reviews,
            openReports, pendingVerifications, openJobRequests, upcomingAppointments,
            await db.SupportRequests.CountAsync(r => r.Status == SupportStatus.Waiting, ct));
    }
}
