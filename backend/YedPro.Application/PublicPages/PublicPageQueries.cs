namespace YedPro.Application.PublicPages;

// Pages lisibles sans compte, écrites par le serveur pour l'aperçu des liens partagés et les moteurs de recherche.
// Aucune coordonnée (téléphone, e-mail) ni nom de client n'y figure.

public sealed record PublicArtisanQuery(Guid ArtisanId) : IQuery<PublicArtisan>;
public sealed record PublicPostQuery(Guid PostId) : IQuery<PublicPost>;
public sealed record PublicListingQuery(Guid ListingId) : IQuery<PublicListing>;

/// <summary>Artisans d'un métier (dans toute la Tunisie, ou dans un gouvernorat), désignés par leur adresse : « plombier », « sfax ».</summary>
public sealed record PublicTradeQuery(string TradeSlug, string? GovernorateSlug) : IQuery<PublicTrade>;

/// <summary>Toutes les pages publiques, pour le plan du site.</summary>
public sealed record SitemapQuery : IQuery<IReadOnlyList<SitemapEntry>>;

public sealed record PublicReview(int Rating, string Comment, DateTime CreatedAt);

public sealed record PublicArtisan(
    Guid Id, string Name, string? AvatarUrl, string? Bio, string? City, string? Governorate, string[] Trades,
    double Rating, int ReviewsCount, bool IsVerified, string? PhotoUrl, IReadOnlyList<PublicReview> Reviews);

public sealed record PublicPost(
    Guid Id, Guid AuthorId, string AuthorName, string? AuthorAvatarUrl, string Text, string Trade, string City,
    string? PhotoUrl, DateTime CreatedAt);

/// <summary>Annonce de la marketplace, sans le nom du vendeur (il peut être un simple client).</summary>
public sealed record PublicListing(Guid Id, string Title, decimal Price, string City, string? Description, string? PhotoUrl, bool Sold);

public sealed record PublicTradeArtisan(Guid Id, string Name, string? City, double Rating, int ReviewsCount, bool IsVerified);

/// <param name="Governorates">Gouvernorats où ce métier est présent.</param>
public sealed record PublicTrade(string Trade, string? Governorate, int Total,
    IReadOnlyList<PublicTradeArtisan> Artisans, IReadOnlyList<string> Governorates);

/// <param name="Path">Chemin sur le site (« /artisans/… »).</param>
public sealed record SitemapEntry(string Path, DateTime? LastModified = null);

/// <summary>Chemins des pages publiques sur le site (les mêmes que dans l'application Angular).</summary>
public static class PublicPaths
{
    public static string Artisan(Guid id) => $"/artisans/{id}";
    public static string Post(Guid id) => $"/publications/{id}";
    public static string Listing(Guid id) => $"/marketplace/{id}";
    public static string Trade(string trade, string? governorate = null) =>
        governorate is null ? $"/metiers/{Slug.Of(trade)}" : $"/metiers/{Slug.Of(trade)}/{Slug.Of(governorate)}";
}
