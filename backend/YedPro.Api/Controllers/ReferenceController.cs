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

    [HttpGet("cities")]
    public Task<ActionResult<IReadOnlyList<CityDto>>> Cities() => Send(new GetCitiesQuery());
}
