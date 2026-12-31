using Microsoft.EntityFrameworkCore;
using YedPro.Application.Artisans.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Artisans;

/// <summary>
/// Recherche d'artisans en deux temps : identifiants dans l'ordre voulu (tri SQL, ou par distance en mémoire),
/// puis cartes des artisans retenus, remises dans cet ordre.
/// </summary>
internal sealed class SearchArtisansHandler(AppDbContext db)
    : IQueryHandler<SearchArtisansQuery, IReadOnlyList<ArtisanCardDto>>
{
    /// <summary>Taille maximale d'une page.</summary>
    private const int MaxTake = 500;

    public async Task<Result<IReadOnlyList<ArtisanCardDto>>> Handle(SearchArtisansQuery search, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var suspended = SocialRules.Suspended(db);
        var query = db.ArtisanProfiles.AsNoTracking().Where(p => !suspended.Contains(p.UserId));
        if (search.ViewerId is { } me)
        {
            var blocked = SocialRules.BlockedWith(db, me);
            query = query.Where(p => !blocked.Contains(p.UserId));
        }

        var tradeId = search.TradeId;
        var cityId = search.CityId;
        var governorate = string.IsNullOrWhiteSpace(search.Governorate) ? null : search.Governorate;
        var availability = search.Availability;
        var q = search.Text;
        if (tradeId is not null)
            query = query.Where(p => p.ArtisanTrades.Any(at => at.TradeId == tradeId));
        if (cityId is not null)
            query = query.Where(p => p.User.CityId == cityId);
        else if (governorate is not null)
            query = query.Where(p => p.User.City!.Governorate == governorate);
        if (availability is not null)
            query = query.Where(p => p.Availability == availability);
        if (search.Urgent)
            query = query.Where(p => p.AcceptsUrgent);
        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(p =>
                p.User.FullName.Contains(q) ||
                p.ArtisanTrades.Any(at => at.Trade.Name.Contains(q)));

        var skip = Math.Max(0, search.Skip);
        var take = Math.Clamp(search.Take, 0, MaxTake);
        var topRated = search.TopRated;
        var lat = search.Lat;
        var lng = search.Lng;
        var radiusKm = search.RadiusKm;
        var geo = lat is >= -90 and <= 90 && lng is >= -180 and <= 180;

        List<Guid> ids;
        Dictionary<Guid, double> distances = new();
        if (geo)
        {
            // Phase 1 : positions (ville) de tous les candidats, tri par distance en mémoire.
            var points = await query.Where(p => p.User.City != null)
                .Select(p => new { p.UserId, p.User.City!.Latitude, p.User.City.Longitude, p.IsVerified, p.AverageRating, Featured = p.FeaturedUntil > now })
                .ToListAsync(ct);
            var ranked = points
                .Select(x => new { x.UserId, x.IsVerified, x.AverageRating, x.Featured, D = Geo.DistanceKm(lat!.Value, lng!.Value, x.Latitude, x.Longitude) })
                .Where(x => radiusKm is null || x.D <= radiusKm)
                .OrderBy(x => Math.Round(x.D, 1))
                .ThenByDescending(x => !topRated && x.Featured)
                .ThenByDescending(x => topRated ? x.AverageRating : (x.IsVerified ? 1 : 0))
                .ThenByDescending(x => x.AverageRating)
                .Skip(skip);
            if (take > 0) ranked = ranked.Take(take);
            var list = ranked.ToList();
            ids = list.Select(x => x.UserId).ToList();
            distances = list.ToDictionary(x => x.UserId, x => Math.Round(x.D, 1));
        }
        else
        {
            query = topRated
                ? query.OrderByDescending(p => p.AverageRating).ThenByDescending(p => p.ReviewsCount)
                : query.OrderByDescending(p => p.FeaturedUntil > now).ThenByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating);
            var paged = query.Skip(skip);
            if (take > 0) paged = paged.Take(take);
            ids = await paged.Select(p => p.UserId).ToListAsync(ct);
        }

        // Phase 2 : cartes des artisans retenus, dans l'ordre calculé.
        var cards = await db.ArtisanProfiles.AsNoTracking().Where(p => ids.Contains(p.UserId)).Select(p => new
        {
            Card = new ArtisanCardDto(
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                p.User.City != null ? p.User.City.Name : null,
                p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability),
            p.AcceptsUrgent,
            Featured = p.FeaturedUntil > now,
            Lat = p.User.City != null ? (double?)p.User.City.Latitude : null,
            Lng = p.User.City != null ? (double?)p.User.City.Longitude : null
        }).ToListAsync(ct);
        var byId = cards.ToDictionary(c => c.Card.UserId);
        return Result.Success<IReadOnlyList<ArtisanCardDto>>(ids.Where(byId.ContainsKey).Select(id =>
        {
            var c = byId[id];
            double? jLat = null, jLng = null;
            if (c.Lat is { } la && c.Lng is { } lo && la != 0)
                (jLat, jLng) = Geo.Jitter(id, la, lo);
            return c.Card with
            {
                AcceptsUrgent = c.AcceptsUrgent,
                IsFeatured = c.Featured,
                DistanceKm = distances.TryGetValue(id, out var d) ? d : null,
                Lat = jLat,
                Lng = jLng
            };
        }).ToList());
    }
}
