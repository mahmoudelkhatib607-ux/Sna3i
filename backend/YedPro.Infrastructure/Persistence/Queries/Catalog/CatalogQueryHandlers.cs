using Microsoft.EntityFrameworkCore;
using YedPro.Application.Catalog.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Catalog;

internal sealed class GetTradesHandler(AppDbContext db) : IQueryHandler<GetTradesQuery, IReadOnlyList<TradeDto>>
{
    public async Task<Result<IReadOnlyList<TradeDto>>> Handle(GetTradesQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<TradeDto>>(await db.Trades.AsNoTracking().Where(t => !t.IsArchived).OrderBy(t => t.Name)
            .Select(t => new TradeDto(t.Id, t.Name, t.Slug)).ToListAsync(ct));
}

internal sealed class GetCitiesHandler(AppDbContext db) : IQueryHandler<GetCitiesQuery, IReadOnlyList<CityDto>>
{
    public async Task<Result<IReadOnlyList<CityDto>>> Handle(GetCitiesQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<CityDto>>(await db.Cities.AsNoTracking().OrderBy(c => c.Name)
            .Select(c => new CityDto(c.Id, c.Name, c.Governorate, c.Latitude, c.Longitude)).ToListAsync(ct));
}

internal sealed class GetCatalogHandler(AppDbContext db) : IQueryHandler<GetCatalogQuery, CatalogDto>
{
    public async Task<Result<CatalogDto>> Handle(GetCatalogQuery query, CancellationToken ct) => new CatalogDto(
        await db.Trades.AsNoTracking().OrderBy(t => t.Id).Select(t => new CatalogTradeDto(t.Name, t.NameAr)).ToListAsync(ct),
        await db.ListingCategories.AsNoTracking().OrderBy(c => c.Id == StandardCategories.Other).ThenBy(c => c.Id)
            .Select(c => new CatalogCategoryDto(c.Id, c.Name, c.NameAr, c.Icon, c.IsArchived)).ToListAsync(ct));
}

internal sealed class GetAdminCatalogHandler(AppDbContext db)
    : IQueryHandler<GetAdminTradesQuery, IReadOnlyList<AdminCatalogItemDto>>, IQueryHandler<GetAdminCategoriesQuery, IReadOnlyList<AdminCatalogItemDto>>
{
    public async Task<Result<IReadOnlyList<AdminCatalogItemDto>>> Handle(GetAdminTradesQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<AdminCatalogItemDto>>(await db.Trades.AsNoTracking().OrderBy(t => t.Name)
            .Select(t => new AdminCatalogItemDto(t.Id, t.Name, t.NameAr, null, t.IsArchived,
                db.ArtisanTrades.Count(a => a.TradeId == t.Id) + db.Posts.Count(p => p.TradeId == t.Id) + db.JobRequests.Count(j => j.TradeId == t.Id)))
            .ToListAsync(ct));

    public async Task<Result<IReadOnlyList<AdminCatalogItemDto>>> Handle(GetAdminCategoriesQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<AdminCatalogItemDto>>(await db.ListingCategories.AsNoTracking().OrderBy(c => c.Name)
            .Select(c => new AdminCatalogItemDto(c.Id, c.Name, c.NameAr, c.Icon, c.IsArchived, db.Listings.Count(l => l.CategoryId == c.Id)))
            .ToListAsync(ct));
}
