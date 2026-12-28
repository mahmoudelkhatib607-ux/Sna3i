using Sna3i.Api.Enums;

namespace Sna3i.Api.Models;

/// <summary>
/// Devis créé par l'artisan dans une conversation (CDC §4.7).
/// Cycle : en attente → accepté / refusé → travaux en cours → terminés.
/// Montants en dinars : <see cref="Total"/> est le total TTC (= HT si TVA à 0 %).
/// </summary>
public class Quote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ConversationId { get; set; }
    public Conversation Conversation { get; set; } = null!;

    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;

    /// <summary>Numéro lisible, par artisan et par année : D2026-0007.</summary>
    public string? Reference { get; set; }
    public string Title { get; set; } = string.Empty;        // "Portail fer forgé"
    public QuoteStatus Status { get; set; } = QuoteStatus.Pending;
    public decimal Total { get; set; }                        // TTC, en dinars (DT)
    /// <summary>Taux de TVA en % (0, 7, 13 ou 19).</summary>
    public decimal VatRate { get; set; }
    public DateTime? ValidUntil { get; set; }                 // fin de validité (UTC)
    public int DepositPercent { get; set; }                   // acompte demandé à l'acceptation
    public string? Notes { get; set; }                        // conditions, délais, garantie…

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RespondedAt { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }

    /// <summary>Demande de travaux à l'origine du devis (optionnelle).</summary>
    public Guid? JobRequestId { get; set; }

    public ICollection<QuoteLine> Lines { get; set; } = new List<QuoteLine>();
}
