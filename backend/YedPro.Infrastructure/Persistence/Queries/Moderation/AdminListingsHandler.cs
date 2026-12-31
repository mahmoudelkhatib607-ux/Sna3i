using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetAdminListingsHandler(AppDbContext db) : IQueryHandler<GetAdminListingsQuery, AdminListingsPageDto>
{
    private const int MaxTake = 100;
    private const string NoAccent = "Latin1_General_CI_AI";

    public async Task<Result<AdminListingsPageDto>> Handle(GetAdminListingsQuery query, CancellationToken ct)
    {
        var reported = AdminListingProjection.Reported(db);
        var q = query.State switch
        {
            AdminListingState.Online => db.Listings.Where(l => l.Status == ListingStatus.Available && l.WithdrawnAt == null),
            AdminListingState.Reserved => db.Listings.Where(l => l.Status == ListingStatus.Reserved && l.WithdrawnAt == null),
            AdminListingState.Sold => db.Listings.Where(l => l.Status == ListingStatus.Sold && l.WithdrawnAt == null),
            AdminListingState.Withdrawn => db.Listings.Where(l => l.WithdrawnAt != null),
            AdminListingState.Reported => reported,
            _ => db.Listings
        };
        if (query.CategoryId is { } category) q = q.Where(l => l.CategoryId == category);
        if (!string.IsNullOrWhiteSpace(query.Governorate)) q = q.Where(l => l.City.Governorate == query.Governorate);
        var text = query.Text?.Trim();
        if (!string.IsNullOrEmpty(text))
            q = q.Where(l => EF.Functions.Collate(l.Title, NoAccent).Contains(text)
                             || EF.Functions.Collate(l.Seller.FullName, NoAccent).Contains(text));

        var page = q.OrderByDescending(l => db.Reports.Any(r => r.Status == ReportStatus.Open
                && r.TargetType == ReportTargetType.Listing && r.TargetId == l.Id))
            .ThenByDescending(l => l.CreatedAt).ThenBy(l => l.Id)
            .Skip(Math.Max(0, query.Skip)).Take(Math.Clamp(query.Take, 1, MaxTake));
        return new AdminListingsPageDto(await q.CountAsync(ct), await db.Listings.CountAsync(ct), await reported.CountAsync(ct),
            await AdminListingProjection.ToDtosAsync(db, page, ct));
    }
}

internal static class AdminListingProjection
{
    /// <summary>Annonces visées par au moins un signalement ouvert.</summary>
    public static IQueryable<Listing> Reported(AppDbContext db) => db.Listings.Where(l => db.Reports.Any(r =>
        r.Status == ReportStatus.Open && r.TargetType == ReportTargetType.Listing && r.TargetId == l.Id));

    public static async Task<List<AdminListingDto>> ToDtosAsync(AppDbContext db, IQueryable<Listing> listings, CancellationToken ct)
    {
        var rows = await listings.AsNoTracking().Select(l => new
        {
            l.Id, l.Title, l.Price, l.Photos, l.CategoryId, l.Status, City = l.City.Name, l.City.Governorate, l.SellerId,
            Seller = l.Seller.FullName, l.CreatedAt, l.WithdrawnAt, l.WithdrawalReason,
            Reports = db.Reports.Count(r => r.Status == ReportStatus.Open && r.TargetType == ReportTargetType.Listing && r.TargetId == l.Id)
        }).ToListAsync(ct);
        return rows.Select(l => new AdminListingDto(l.Id, l.Title, l.Price, l.Photos[0], l.CategoryId, l.Status, l.City, l.Governorate,
            l.SellerId, l.Seller, l.CreatedAt, l.Reports, l.WithdrawnAt, l.WithdrawalReason)).ToList();
    }
}
