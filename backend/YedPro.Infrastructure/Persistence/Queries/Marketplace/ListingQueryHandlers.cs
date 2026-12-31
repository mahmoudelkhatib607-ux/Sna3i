using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Marketplace.Queries;
using YedPro.Infrastructure.Persistence.Repositories;

namespace YedPro.Infrastructure.Persistence.Queries.Marketplace;

internal sealed class SearchListingsHandler(AppDbContext db) : IQueryHandler<SearchListingsQuery, IReadOnlyList<ListingCardDto>>
{
    private const int MaxWords = 6;

    public async Task<Result<IReadOnlyList<ListingCardDto>>> Handle(SearchListingsQuery query, CancellationToken ct)
    {
        var q = ListingProjection.Visible(db, query.ViewerId).Where(l => l.Status != ListingStatus.Sold && l.WithdrawnAt == null);
        if (query.CategoryId is { } category) q = q.Where(l => l.CategoryId == category);
        if (query.Condition is { } condition) q = q.Where(l => l.Condition == condition);
        if (query.CityId is { } cityId) q = q.Where(l => l.CityId == cityId);
        else if (!string.IsNullOrWhiteSpace(query.Governorate)) q = q.Where(l => l.City.Governorate == query.Governorate);
        if (query.MinPrice is { } min) q = q.Where(l => l.Price >= min);
        if (query.MaxPrice is { } max) q = q.Where(l => l.Price <= max);
        if (query.SellerId is { } sellerId) q = q.Where(l => l.SellerId == sellerId);
        // Tous les mots, dans le titre ou la description, sans tenir compte des accents.
        foreach (var word in (query.Text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Take(MaxWords))
            q = q.Where(l => EF.Functions.Collate(l.Title, NoAccent).Contains(word)
                             || EF.Functions.Collate(l.Description!, NoAccent).Contains(word));

        q = query.Sort switch
        {
            ListingSort.PriceAsc => q.OrderBy(l => l.Price).ThenByDescending(l => l.CreatedAt).ThenBy(l => l.Id),
            ListingSort.PriceDesc => q.OrderByDescending(l => l.Price).ThenByDescending(l => l.CreatedAt).ThenBy(l => l.Id),
            _ => q.OrderByDescending(l => l.CreatedAt).ThenBy(l => l.Id)
        };
        var size = Math.Clamp(query.Size, 1, 60);
        return Result.Success<IReadOnlyList<ListingCardDto>>(await ListingProjection.CardsAsync(db,
            q.Skip((Math.Clamp(query.Page, 1, 1000) - 1) * size).Take(size), query.ViewerId, ct));
    }

    private const string NoAccent = "Latin1_General_CI_AI";
}

internal sealed class GetListingHandler(AppDbContext db) : IQueryHandler<GetListingQuery, ListingDto>
{
    public async Task<Result<ListingDto>> Handle(GetListingQuery query, CancellationToken ct)
    {
        var me = query.ViewerId ?? Guid.Empty;
        // L'administrateur voit aussi les annonces retirées et celles des comptes suspendus.
        var visible = query.AsAdmin ? db.Listings.AsNoTracking() : ListingProjection.Visible(db, query.ViewerId);
        var l = await visible.Where(x => x.Id == query.ListingId)
            .Select(x => new
            {
                Listing = x,
                City = x.City,
                Seller = new
                {
                    x.Seller.FullName, x.Seller.AvatarUrl, x.Seller.CreatedAt,
                    Profile = x.Seller.ArtisanProfile == null ? null : new
                    {
                        x.Seller.ArtisanProfile.IsVerified, x.Seller.ArtisanProfile.AverageRating, x.Seller.ArtisanProfile.ReviewsCount
                    }
                },
                Active = db.Listings.Count(o => o.SellerId == x.SellerId && o.Status != ListingStatus.Sold && o.WithdrawnAt == null),
                Saved = db.SavedListings.Any(s => s.ListingId == x.Id && s.UserId == me)
            }).FirstOrDefaultAsync(ct);
        if (l is null) return Error.NotFound();

        var x = l.Listing;
        return new ListingDto(x.Id, x.Title, x.Price, x.PreviousPrice, x.CategoryId, x.Condition, x.Status, x.CityId, l.City.Name,
            l.City.Governorate, l.City.Latitude, l.City.Longitude, x.Description, x.Photos, x.CreatedAt,
            new ListingSellerDto(x.SellerId, l.Seller.FullName, l.Seller.AvatarUrl, l.Seller.Profile is not null,
                l.Seller.Profile?.IsVerified ?? false, l.Seller.Profile?.AverageRating ?? 0, l.Seller.Profile?.ReviewsCount ?? 0,
                l.Seller.CreatedAt, l.Active))
        {
            IsMine = x.SellerId == query.ViewerId,
            Saved = l.Saved,
            IsWithdrawn = x.IsWithdrawn,
            WithdrawalReason = x.WithdrawalReason,
            MyConversationId = query.ViewerId is { } viewer && viewer != x.SellerId
                ? await ListingMessaging.CardOf(db, viewer, x.Id).Select(m => (Guid?)m.ConversationId).FirstOrDefaultAsync(ct)
                : null
        };
    }
}

internal sealed class GetMyListingsHandler(AppDbContext db) : IQueryHandler<GetMyListingsQuery, IReadOnlyList<ListingCardDto>>
{
    public async Task<Result<IReadOnlyList<ListingCardDto>>> Handle(GetMyListingsQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<ListingCardDto>>(await ListingProjection.CardsAsync(db,
            db.Listings.AsNoTracking().Where(l => l.SellerId == query.SellerId)
                .OrderBy(l => l.Status).ThenByDescending(l => l.CreatedAt).Take(200), query.SellerId, ct));
}

internal sealed class GetSavedListingsHandler(AppDbContext db) : IQueryHandler<GetSavedListingsQuery, IReadOnlyList<ListingCardDto>>
{
    public async Task<Result<IReadOnlyList<ListingCardDto>>> Handle(GetSavedListingsQuery query, CancellationToken ct)
    {
        var saved = from s in db.SavedListings
                    join l in ListingProjection.Visible(db, query.UserId) on s.ListingId equals l.Id
                    where s.UserId == query.UserId
                    orderby s.CreatedAt descending
                    select l;
        return Result.Success<IReadOnlyList<ListingCardDto>>(await ListingProjection.CardsAsync(db, saved.Take(200), query.UserId, ct));
    }
}

internal static class ListingProjection
{
    /// <summary>
    /// Annonces que cet utilisateur (ou un visiteur) peut voir : vendeur ni suspendu, ni bloqué avec lui, et annonce pas
    /// retirée par un administrateur (sauf la sienne).
    /// </summary>
    public static IQueryable<Listing> Visible(AppDbContext db, Guid? viewerId)
    {
        var suspended = SocialRules.Suspended(db);
        var q = db.Listings.AsNoTracking().Where(l => !suspended.Contains(l.SellerId));
        if (viewerId is not { } me) return q.Where(l => l.WithdrawnAt == null);
        var blocked = SocialRules.BlockedWith(db, me);
        return q.Where(l => !blocked.Contains(l.SellerId) && (l.WithdrawnAt == null || l.SellerId == me));
    }

    public static async Task<List<ListingCardDto>> CardsAsync(AppDbContext db, IQueryable<Listing> q, Guid? viewerId, CancellationToken ct)
    {
        var me = viewerId ?? Guid.Empty;
        var rows = await q.Select(l => new
        {
            l.Id, l.Title, l.Price, l.PreviousPrice, l.CategoryId, l.Condition, l.Status, City = l.City.Name, l.Photos, l.CreatedAt,
            l.WithdrawnAt, l.WithdrawalReason,
            Saved = db.SavedListings.Any(s => s.ListingId == l.Id && s.UserId == me), Mine = l.SellerId == me
        }).ToListAsync(ct);
        return rows.Select(l => new ListingCardDto(l.Id, l.Title, l.Price, l.PreviousPrice, l.CategoryId, l.Condition, l.Status,
            l.City, l.Photos[0], l.CreatedAt, l.Saved, l.Mine)
        {
            IsWithdrawn = l.WithdrawnAt is not null,
            WithdrawalReason = l.Mine ? l.WithdrawalReason : null
        }).ToList();
    }
}
