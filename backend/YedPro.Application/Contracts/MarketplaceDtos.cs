using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

/// <summary>Publication ou modification d'une annonce ; <c>Price</c> 0 = gratuit.</summary>
public record SaveListingDto
{
    [Required, MinLength(Listing.TitleMinLength), MaxLength(Listing.TitleMaxLength)] public string Title { get; init; } = "";
    [Range(0, 10_000_000)] public decimal Price { get; init; }
    public ListingCategory Category { get; init; }
    public ListingCondition Condition { get; init; }
    [Range(1, int.MaxValue)] public int CityId { get; init; }
    [MaxLength(Listing.DescriptionMaxLength)] public string? Description { get; init; }
    [Required, MaxLength(Listing.MaxPhotos)] public string[] Photos { get; init; } = [];
}

public record ChangeListingStatusDto(ListingStatus Status);

public record ContactSellerDto([Required, MinLength(1), MaxLength(2000)] string Message);

/// <summary>Annonce dans une grille.</summary>
public record ListingCardDto(Guid Id, string Title, decimal Price, decimal? PreviousPrice, ListingCategory Category,
    ListingCondition Condition, ListingStatus Status, string City, string Photo, DateTime CreatedAt, bool Saved, bool IsMine)
{
    /// <summary>Retirée par un administrateur (visible par le vendeur seulement), avec le motif.</summary>
    public bool IsWithdrawn { get; init; }
    public string? WithdrawalReason { get; init; }
}

public record ListingSellerDto(Guid Id, string Name, string? AvatarUrl, bool IsArtisan, bool IsVerified, double Rating,
    int ReviewsCount, DateTime MemberSince, int ActiveListings);

/// <summary>Page d'une annonce. La carte montre la ville, jamais l'adresse du vendeur.</summary>
public record ListingDto(Guid Id, string Title, decimal Price, decimal? PreviousPrice, ListingCategory Category,
    ListingCondition Condition, ListingStatus Status, int CityId, string City, string Governorate,
    double Latitude, double Longitude, string? Description, IReadOnlyList<string> Photos, DateTime CreatedAt,
    ListingSellerDto Seller)
{
    public bool IsMine { get; init; }
    public bool Saved { get; init; }
    /// <summary>Retirée par un administrateur : visible par le vendeur et les administrateurs, avec le motif.</summary>
    public bool IsWithdrawn { get; init; }
    public string? WithdrawalReason { get; init; }
    /// <summary>Discussion où j'ai déjà écrit au vendeur pour cette annonce.</summary>
    public Guid? MyConversationId { get; init; }
}
