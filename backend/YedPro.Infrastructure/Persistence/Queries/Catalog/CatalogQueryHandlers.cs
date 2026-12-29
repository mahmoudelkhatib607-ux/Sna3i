using Microsoft.EntityFrameworkCore;
using YedPro.Application.Catalog.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Catalog;

internal sealed class GetTradesHandler(AppDbContext db) : IQueryHandler<GetTradesQuery, IReadOnlyList<TradeDto>>
{
    public async Task<Result<IReadOnlyList<TradeDto>>> Handle(GetTradesQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<TradeDto>>(await db.Trades.AsNoTracking().OrderBy(t => t.Name)
            .Select(t => new TradeDto(t.Id, t.Name, t.Slug)).ToListAsync(ct));
}

internal sealed class GetCitiesHandler(AppDbContext db) : IQueryHandler<GetCitiesQuery, IReadOnlyList<CityDto>>
{
    public async Task<Result<IReadOnlyList<CityDto>>> Handle(GetCitiesQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<CityDto>>(await db.Cities.AsNoTracking().OrderBy(c => c.Name)
            .Select(c => new CityDto(c.Id, c.Name, c.Governorate, c.Latitude, c.Longitude)).ToListAsync(ct));
}
