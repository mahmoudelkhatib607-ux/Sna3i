using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;

namespace Sna3i.Api.Controllers;

/// <summary>Référentiels publics : métiers et villes (pour les filtres et formulaires).</summary>
[ApiController]
[Route("")]
public class ReferenceController : ControllerBase
{
    private readonly AppDbContext _db;
    public ReferenceController(AppDbContext db) => _db = db;

    [HttpGet("trades")]
    public async Task<IEnumerable<TradeDto>> Trades() =>
        await _db.Trades.OrderBy(t => t.Name)
            .Select(t => new TradeDto(t.Id, t.Name, t.Slug)).ToListAsync();

    [HttpGet("cities")]
    public async Task<IEnumerable<CityDto>> Cities() =>
        await _db.Cities.OrderBy(c => c.Name)
            .Select(c => new CityDto(c.Id, c.Name, c.Governorate, c.Latitude, c.Longitude)).ToListAsync();
}
