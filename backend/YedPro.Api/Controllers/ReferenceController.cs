using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Catalog.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Référentiels publics : métiers et villes (pour les filtres et formulaires).</summary>
[ApiController]
[Route("")]
public class ReferenceController : ApiControllerBase
{
    [HttpGet("trades")]
    public Task<ActionResult<IReadOnlyList<TradeDto>>> Trades() => Send(new GetTradesQuery());

    /// <summary>GET /catalog — noms des métiers et des catégories (avec les traductions données par l'administrateur).</summary>
    [HttpGet("catalog")]
    public Task<ActionResult<CatalogDto>> Catalog() => Send(new GetCatalogQuery());

    [HttpGet("cities")]
    public Task<ActionResult<IReadOnlyList<CityDto>>> Cities() => Send(new GetCitiesQuery());
}
