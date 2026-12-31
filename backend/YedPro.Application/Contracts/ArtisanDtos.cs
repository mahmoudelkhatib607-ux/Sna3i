
namespace YedPro.Application.Contracts;

/// <summary>Carte artisan dans les résultats de recherche (CDC §4.5).</summary>
public record ArtisanCardDto(
    Guid UserId,
    string FullName,
    string? AvatarUrl,
    string? CityName,
    string[] Trades,
    double AverageRating,
    int ReviewsCount,
    bool IsVerified,
    Availability Availability)
{
    public bool AcceptsUrgent { get; init; }
    /// <summary>Mis en avant par YedPro : affiché en premier, avec une mention.</summary>
    public bool IsFeatured { get; init; }
    /// <summary>Distance en km depuis la position de recherche (à l'échelle de la ville).</summary>
    public double? DistanceKm { get; init; }
    /// <summary>Position approximative pour la carte (centre-ville légèrement décalé, jamais l'adresse).</summary>
    public double? Lat { get; init; }
    public double? Lng { get; init; }
}

public record ArtisanDetailDto(
    Guid UserId,
    string FullName,
    string? AvatarUrl,
    string? Bio,
    string? CityName,
    int YearsExperience,
    string[] Trades,
    double AverageRating,
    int ReviewsCount,
    bool IsVerified,
    Availability Availability,
    IEnumerable<PostDto> Portfolio,
    IEnumerable<ReviewDto> Reviews,
    bool IsFollowedByMe,
    int FollowersCount)
{
    /// <summary>L'utilisateur connecté peut laisser un avis (devis accepté, pas encore d'avis).</summary>
    public bool CanReview { get; init; }
    /// <summary>Délégation de l'artisan (identifiant : deux délégations peuvent porter le même nom).</summary>
    public int? CityId { get; init; }
    public bool BlockedByMe { get; init; }
    public bool AcceptsUrgent { get; init; }
    public bool PhoneVerified { get; init; }
    /// <summary>« Répond généralement en moins d'une heure » (null si pas assez d'échanges).</summary>
    public string? ResponseTimeLabel { get; init; }
    public bool FastResponder { get; init; }
    public IEnumerable<PortfolioItemDto> BeforeAfter { get; init; } = Array.Empty<PortfolioItemDto>();
}

/// <summary>Artisan suivi (liste des abonnements / contacts).</summary>
public record FollowDto(
    Guid UserId,
    string FullName,
    string? AvatarUrl,
    string? CityName);

public record UpdateArtisanProfileDto(
    string? Bio,
    int YearsExperience,
    int? CityId,
    Availability Availability,
    int[]? TradeIds)
{
    public bool? AcceptsUrgent { get; init; }
}
