namespace YedPro.Domain.Quotes;

/// <summary>Ligne d'un devis : quantité × prix unitaire HT = montant. N'existe qu'à l'intérieur de son devis.</summary>
public sealed class QuoteLine : Entity<Guid>
{
    /// <summary>Montant maximal d'une ligne (DT).</summary>
    public const decimal MaxAmount = 10_000_000m;

    private QuoteLine() { } // EF Core

    public Guid QuoteId { get; private set; }
    public Quote Quote { get; private set; } = null!;
    public string Label { get; private set; } = string.Empty;   // "Fabrication (3,2 m)"
    public decimal Quantity { get; private set; } = 1;
    public string? Unit { get; private set; }                   // u, m², ml, h, forfait
    public decimal UnitPrice { get; private set; }
    public decimal Amount { get; private set; }                 // montant HT de la ligne
    public int SortOrder { get; private set; }

    /// <summary>
    /// Ligne validée : libellé obligatoire, quantité 1 par défaut, prix unitaire déduit du montant
    /// s'il n'est pas saisi, montant arrondi à 2 décimales et compris entre 0 et <see cref="MaxAmount"/>.
    /// </summary>
    internal static Result<QuoteLine> Create(QuoteLineDraft draft, int sortOrder)
    {
        if (string.IsNullOrWhiteSpace(draft.Label)) return QuoteErrors.LineWithoutLabel;
        var quantity = draft.Quantity <= 0 ? 1 : draft.Quantity;
        var unitPrice = draft.UnitPrice > 0 ? draft.UnitPrice : draft.Amount / quantity;
        var amount = Math.Round(quantity * unitPrice, 2);
        if (amount < 0 || amount > MaxAmount) return QuoteErrors.InvalidLineAmount;

        return new QuoteLine
        {
            Id = Guid.NewGuid(),
            Label = draft.Label.Trim(),
            Quantity = quantity,
            Unit = string.IsNullOrWhiteSpace(draft.Unit) ? null : draft.Unit.Trim(),
            UnitPrice = Math.Round(unitPrice, 2),
            Amount = amount,
            SortOrder = sortOrder
        };
    }
}
