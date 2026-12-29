namespace YedPro.Application.Catalog.Queries;

/// <summary>Métiers, par ordre alphabétique (filtres et formulaires).</summary>
public sealed record GetTradesQuery : IQuery<IReadOnlyList<TradeDto>>;

/// <summary>Villes avec leur centre (recherche « près de moi »), par ordre alphabétique.</summary>
public sealed record GetCitiesQuery : IQuery<IReadOnlyList<CityDto>>;
