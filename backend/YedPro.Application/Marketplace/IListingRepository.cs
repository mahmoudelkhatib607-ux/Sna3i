namespace YedPro.Application.Marketplace;

/// <summary>Dépôt de l'agrégat Annonce et des annonces enregistrées (écriture).</summary>
public interface IListingRepository
{
    Task<Listing?> GetAsync(Guid id, CancellationToken ct = default);
    void Add(Listing listing);
    void Remove(Listing listing);

    /// <summary>Rayon proposé (existant et pas masqué).</summary>
    Task<bool> IsCategoryOpenAsync(int categoryId, CancellationToken ct = default);

    Task<bool> CityExistsAsync(int cityId, CancellationToken ct = default);

    /// <summary>Annonces publiées par le vendeur après cette date (limite quotidienne).</summary>
    Task<int> CountPublishedSinceAsync(Guid sellerId, DateTime sinceUtc, CancellationToken ct = default);

    /// <summary>L'annonce existe et son vendeur n'est ni suspendu, ni bloqué avec cet utilisateur.</summary>
    Task<bool> IsVisibleAsync(Guid id, Guid userId, CancellationToken ct = default);

    Task<SavedListing?> FindSavedAsync(Guid userId, Guid listingId, CancellationToken ct = default);
    void AddSaved(SavedListing saved);

    /// <summary>Retire des enregistrements tout de suite (sans effet si absente).</summary>
    Task UnsaveAsync(Guid userId, Guid listingId, CancellationToken ct = default);
}
