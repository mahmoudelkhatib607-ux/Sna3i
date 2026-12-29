namespace YedPro.Application.Quotes;

/// <summary>Dépôt de l'agrégat Devis (écriture) : un devis est chargé entier, avec ses lignes et sa conversation.</summary>
public interface IQuoteRepository
{
    Task<Quote?> GetAsync(Guid id, CancellationToken ct = default);
    void Add(Quote quote);

    /// <summary>Devis émis par l'artisan depuis une date (numérotation annuelle).</summary>
    Task<int> CountIssuedByArtisanSinceAsync(Guid artisanId, DateTime sinceUtc, CancellationToken ct = default);
}
