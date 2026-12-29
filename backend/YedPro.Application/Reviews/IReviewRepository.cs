namespace YedPro.Application.Reviews;

/// <summary>Dépôt de l'agrégat Avis (écriture) et règles de lecture qui décident d'un avis vérifié.</summary>
public interface IReviewRepository
{
    /// <summary>Le client a-t-il déjà laissé un avis à cet artisan ? (un avis par paire)</summary>
    Task<bool> ExistsAsync(Guid artisanId, Guid clientId, CancellationToken ct = default);

    Task<Review?> GetAsync(Guid id, CancellationToken ct = default);
    void Add(Review review);

    /// <summary>
    /// Devis ouvrant droit à un avis vérifié : devis de cet artisan au client, accepté
    /// (ou travaux en cours / terminés). Le plus avancé d'abord, puis le plus récent.
    /// </summary>
    Task<Guid?> FindEligibleQuoteAsync(Guid clientId, Guid artisanId, CancellationToken ct = default);

    /// <summary>Somme et nombre des notes visibles (non masquées) de l'artisan, sans l'avis indiqué.</summary>
    Task<(long Sum, int Count)> GetVisibleRatingTotalsAsync(Guid artisanId, Guid excludedReviewId, CancellationToken ct = default);
}
