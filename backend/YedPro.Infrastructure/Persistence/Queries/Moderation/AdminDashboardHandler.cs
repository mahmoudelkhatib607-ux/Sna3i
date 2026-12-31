using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetAdminDashboardHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetAdminDashboardQuery, AdminDashboardDto>
{
    private const int Weeks = 12;
    private const int WeekSeconds = 7 * 24 * 3600;

    public async Task<Result<AdminDashboardDto>> Handle(GetAdminDashboardQuery query, CancellationToken ct)
    {
        var days = query.Days is 7 or 365 ? query.Days : 30;
        var now = clock.GetUtcNow().UtcDateTime;
        var since = now.AddDays(-days);

        // Un artisan est aussi client : « clients » compte les comptes sans profil d'artisan, hors administrateurs.
        var admins = db.UserRoles.Where(ur => db.Roles.Any(r => r.Id == ur.RoleId && r.Name == Roles.Admin)).Select(ur => ur.UserId);
        var artisans = db.Users.AsNoTracking().Where(u => u.ArtisanProfile != null);
        var clients = db.Users.AsNoTracking().Where(u => u.ArtisanProfile == null && !admins.Contains(u.Id));
        var online = db.Listings.AsNoTracking().Where(l => l.Status != ListingStatus.Sold && l.WithdrawnAt == null);
        var accepted = db.Quotes.AsNoTracking().Where(q => q.RespondedAt != null
            && (q.Status == QuoteStatus.Accepted || q.Status == QuoteStatus.InProgress || q.Status == QuoteStatus.Completed));
        var jobs = db.JobRequests.AsNoTracking();

        async Task<AdminKpiDto> Kpi(int total, IQueryable<DateTime> dates)
        {
            var before = since.AddDays(-days);
            return new AdminKpiDto(total, await dates.CountAsync(d => d >= since, ct), await dates.CountAsync(d => d >= before && d < since, ct));
        }

        var artisansKpi = await Kpi(await artisans.CountAsync(ct), artisans.Select(u => u.CreatedAt));
        var clientsKpi = await Kpi(await clients.CountAsync(ct), clients.Select(u => u.CreatedAt));
        var listingsKpi = await Kpi(await online.CountAsync(ct), db.Listings.Select(l => l.CreatedAt));
        var jobsKpi = await Kpi(await jobs.CountAsync(ct), jobs.Select(j => j.CreatedAt));
        var acceptedKpi = await Kpi(await accepted.CountAsync(ct), accepted.Select(q => q.RespondedAt!.Value));

        var openReports = db.Reports.AsNoTracking().Where(r => r.Status == ReportStatus.Open);
        var pendingVerifications = await db.ArtisanProfiles.CountAsync(p => !p.IsVerified
            && db.VerificationDocuments.Any(d => d.UserId == p.UserId && d.Status == DocumentStatus.Pending), ct);

        // Carte
        Task<Dictionary<string, int>> ByGovernorate(IQueryable<string> names) =>
            names.GroupBy(g => g).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        var artisansBy = await ByGovernorate(artisans.Where(u => u.City != null).Select(u => u.City!.Governorate));
        var clientsBy = await ByGovernorate(clients.Where(u => u.City != null).Select(u => u.City!.Governorate));
        var listingsBy = await ByGovernorate(online.Select(l => l.City.Governorate));
        var jobsBy = await ByGovernorate(jobs.Where(j => j.CreatedAt >= since && (j.City != null || j.Client.City != null))
            .Select(j => j.City != null ? j.City.Governorate : j.Client.City!.Governorate));
        var acceptedBy = await ByGovernorate(accepted.Where(q => q.RespondedAt >= since && q.Conversation.Client.City != null)
            .Select(q => q.Conversation.Client.City!.Governorate));
        var governorates = (await db.Cities.Select(c => c.Governorate).Distinct().ToListAsync(ct)).Order()
            .Select(g => new AdminGovernorateDto(g, artisansBy.GetValueOrDefault(g), clientsBy.GetValueOrDefault(g),
                listingsBy.GetValueOrDefault(g), jobsBy.GetValueOrDefault(g), acceptedBy.GetValueOrDefault(g))).ToList();

        // Courbe : douze semaines glissantes, la dernière se termine maintenant.
        var start = now.AddSeconds(-Weeks * WeekSeconds);
        async Task<Dictionary<int, int>> ByWeek(IQueryable<DateTime> dates) =>
            (await dates.Where(d => d >= start).GroupBy(d => EF.Functions.DateDiffSecond(start, d) / WeekSeconds)
                .Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct))
            .GroupBy(g => Math.Min(g.Key, Weeks - 1)).ToDictionary(g => g.Key, g => g.Sum(x => x.Count));
        var signUps = await ByWeek(db.Users.Select(u => u.CreatedAt));
        var weekJobs = await ByWeek(jobs.Select(j => j.CreatedAt));
        var weekListings = await ByWeek(db.Listings.Select(l => l.CreatedAt));
        var weekQuotes = await ByWeek(db.Quotes.Select(q => q.CreatedAt));
        var weeks = Enumerable.Range(0, Weeks).Select(i => new AdminWeekDto(start.AddSeconds((long)i * WeekSeconds),
            signUps.GetValueOrDefault(i), weekJobs.GetValueOrDefault(i), weekListings.GetValueOrDefault(i), weekQuotes.GetValueOrDefault(i))).ToList();

        var trades = await db.Trades.AsNoTracking()
            .Select(t => new { t.Name, Count = db.JobRequests.Count(j => j.TradeId == t.Id && j.CreatedAt >= since) })
            .OrderByDescending(t => t.Count).ThenBy(t => t.Name).ToListAsync(ct);

        return new AdminDashboardDto(days, artisansKpi, clientsKpi, listingsKpi, jobsKpi, acceptedKpi,
            await openReports.CountAsync(ct), await openReports.MinAsync(r => (DateTime?)r.CreatedAt, ct), pendingVerifications,
            await AdminListingProjection.Reported(db).CountAsync(ct),
            governorates, weeks, trades.Select(t => new AdminTradeDemandDto(t.Name, t.Count)).ToList());
    }
}
