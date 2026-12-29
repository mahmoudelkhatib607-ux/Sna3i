using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries.Reviews;

/// <summary>Lecture partagée par le dépôt des avis, le profil artisan et l'ancien point d'entrée de l'Api.</summary>
public static class ReviewEligibilityQueries
{
    /// <summary>
    /// Devis ouvrant droit à un avis vérifié : devis de cet artisan au client, accepté
    /// (ou travaux en cours / terminés). Le plus avancé d'abord.
    /// </summary>
    public static Task<Guid?> EligibleQuoteAsync(AppDbContext db, Guid clientId, Guid artisanId, CancellationToken ct = default) =>
        db.Quotes
            .Where(q => q.ArtisanId == artisanId && q.Conversation.ClientId == clientId
                        && (q.Status == QuoteStatus.Accepted || q.Status == QuoteStatus.InProgress || q.Status == QuoteStatus.Completed))
            .OrderByDescending(q => q.Status == QuoteStatus.Completed).ThenByDescending(q => q.CreatedAt)
            .Select(q => (Guid?)q.Id)
            .FirstOrDefaultAsync(ct);
}
