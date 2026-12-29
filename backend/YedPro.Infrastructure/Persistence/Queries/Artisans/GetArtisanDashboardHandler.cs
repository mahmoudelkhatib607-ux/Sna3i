using Microsoft.EntityFrameworkCore;
using YedPro.Application.Artisans.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Artisans;

/// <summary>
/// Statistiques de l'artisan sur la période (et la précédente) : vues uniques du profil par jour (heure de Tunis),
/// contacts, réactivité, devis, chiffre d'affaires, avis, abonnés, rendez-vous, demandes ouvertes.
/// </summary>
internal sealed class GetArtisanDashboardHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<GetArtisanDashboardQuery, DashboardDto>
{
    private static readonly QuoteStatus[] AcceptedStatuses = [QuoteStatus.Accepted, QuoteStatus.InProgress, QuoteStatus.Completed];

    public async Task<Result<DashboardDto>> Handle(GetArtisanDashboardQuery query, CancellationToken ct)
    {
        var me = query.ArtisanId;
        var now = clock.GetUtcNow().UtcDateTime;
        var period = DashboardPeriod.EndingAt(now, query.Days);
        var profile = await db.ArtisanProfiles.AsNoTracking().Include(p => p.User).FirstOrDefaultAsync(p => p.UserId == me, ct);
        if (profile is null) return ArtisanErrors.NotFound;

        var from = period.From;
        var prevFrom = period.PreviousFrom;
        var fromUtc = period.FromUtc;
        var prevFromUtc = period.PreviousFromUtc;

        var viewRows = await db.ProfileViews.Where(v => v.ArtisanId == me && v.Day >= prevFrom)
            .GroupBy(v => v.Day).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync(ct);
        var byDay = viewRows.ToDictionary(r => r.Day, r => r.Count);
        var series = period.EachDay()
            .Select(d => new DayCountDto(d.ToString("yyyy-MM-dd"), byDay.GetValueOrDefault(d))).ToList();
        var views = viewRows.Where(r => r.Day >= from).Sum(r => r.Count);
        var viewsPrev = viewRows.Where(r => r.Day < from).Sum(r => r.Count);

        var contacts = await db.Conversations.CountAsync(c => c.ArtisanId == me && c.CreatedAt >= fromUtc, ct);
        var contactsPrev = await db.Conversations.CountAsync(c => c.ArtisanId == me && c.CreatedAt >= prevFromUtc && c.CreatedAt < fromUtc, ct);

        var response = await ResponseStats.MeasureAsync(db, me, now, ct: ct);

        var quotes = await db.Quotes.Where(q => q.ArtisanId == me && q.CreatedAt >= fromUtc && q.Status != QuoteStatus.Cancelled)
            .Select(q => new { q.Status, q.Total }).ToListAsync(ct);
        var accepted = AcceptedStatuses;

        var followers = await db.Follows.CountAsync(f => f.ArtisanId == me, ct);
        var newFollowers = await db.Follows.CountAsync(f => f.ArtisanId == me && f.CreatedAt >= fromUtc, ct);
        var upcoming = await db.Appointments.CountAsync(a => a.ArtisanId == me && a.Status == AppointmentStatus.Confirmed && a.StartAt > now, ct);
        var pendingAppts = await db.Appointments.CountAsync(a => a.ArtisanId == me && a.Status == AppointmentStatus.Requested && a.StartAt > now, ct);
        var myTrades = db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == me).Select(t => t.TradeId);
        var openJobs = await db.JobRequests.CountAsync(j => j.Status == JobRequestStatus.Open && j.ClientId != me
            && myTrades.Contains(j.TradeId) && !j.Responses.Any(r => r.ArtisanId == me), ct);

        return new DashboardDto(period.Days, views, viewsPrev, series, contacts, contactsPrev,
            response.Rate, response.MedianMinutes is { } m ? Math.Round(m) : null, response.Label, response.Fast,
            quotes.Count, quotes.Count(q => accepted.Contains(q.Status)), quotes.Count(q => q.Status == QuoteStatus.Pending),
            quotes.Count(q => q.Status == QuoteStatus.Completed), quotes.Where(q => accepted.Contains(q.Status)).Sum(q => q.Total),
            profile.AverageRating, profile.ReviewsCount, followers, newFollowers,
            upcoming, pendingAppts, openJobs, profile.IsVerified, profile.User.PhoneNumberConfirmed);
    }
}
