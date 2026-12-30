namespace YedPro.Domain.Marketplace;

/// <summary>Annonce enregistrée par un utilisateur.</summary>
public sealed class SavedListing
{
    private SavedListing() { } // EF Core

    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public Guid ListingId { get; private set; }
    public Listing Listing { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }

    public static SavedListing Create(Guid userId, Guid listingId, DateTime nowUtc) =>
        new() { UserId = userId, ListingId = listingId, CreatedAt = nowUtc };
}
