namespace YedPro.Application.Catalog.Queries;

/// <summary>Métiers proposés, par nom (les métiers masqués n'y sont pas).</summary>
public sealed record GetTradesQuery : IQuery<IReadOnlyList<TradeDto>>;

/// <summary>Délégations et villes, par nom.</summary>
public sealed record GetCitiesQuery : IQuery<IReadOnlyList<CityDto>>;

/// <summary>Noms des métiers et des catégories, masqués compris (des contenus publiés les portent encore).</summary>
public sealed record GetCatalogQuery : IQuery<CatalogDto>;

/// <summary>Métiers vus par l'administrateur, avec leur nombre d'utilisations.</summary>
public sealed record GetAdminTradesQuery : IQuery<IReadOnlyList<AdminCatalogItemDto>>;

public sealed record GetAdminCategoriesQuery : IQuery<IReadOnlyList<AdminCatalogItemDto>>;
