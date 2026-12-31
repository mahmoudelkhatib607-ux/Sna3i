namespace YedPro.Application.Marketplace.Queries;

public enum ListingSort { Recent = 0, PriceAsc = 1, PriceDesc = 2 }

/// <summary>
/// Annonces à vendre (disponibles ou réservées), visibles sans compte. <paramref name="ViewerId"/> null = visiteur ;
/// les vendeurs suspendus ou bloqués n'apparaissent pas.
/// </summary>
public sealed record SearchListingsQuery(Guid? ViewerId, string? Text, ListingCategory? Category, string? Governorate, int? CityId,
    decimal? MinPrice, decimal? MaxPrice, ListingCondition? Condition, Guid? SellerId, ListingSort Sort, int Page, int Size)
    : IQuery<IReadOnlyList<ListingCardDto>>;

/// <summary>Une annonce, même vendue (lien permanent).</summary>
public sealed record GetListingQuery(Guid? ViewerId, Guid ListingId, bool AsAdmin = false) : IQuery<ListingDto>;

/// <summary>Mes annonces : à vendre d'abord, puis les vendues.</summary>
public sealed record GetMyListingsQuery(Guid SellerId) : IQuery<IReadOnlyList<ListingCardDto>>;

/// <summary>Annonces que j'ai enregistrées (les dernières enregistrées d'abord).</summary>
public sealed record GetSavedListingsQuery(Guid UserId) : IQuery<IReadOnlyList<ListingCardDto>>;
