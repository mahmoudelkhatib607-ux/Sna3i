namespace YedPro.Domain.Quotes;

/// <summary>
/// Ancienne version d'un devis, figée quand l'artisan l'a modifié. N'existe qu'à l'intérieur de son devis :
/// le client et l'artisan peuvent la relire, elle ne change plus.
/// </summary>
public sealed class QuoteRevision : Entity<Guid>
{
    private readonly List<QuoteRevisionLine> _lines = new();

    private QuoteRevision() { } // EF Core

    public Guid QuoteId { get; private set; }
    public int Version { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public decimal Total { get; private set; }
    public decimal VatPercent { get; private set; }
    public DateTime? ValidUntil { get; private set; }
    public int DepositPercent { get; private set; }
    public string? Notes { get; private set; }
    /// <summary>Envoi de cette version au client (UTC).</summary>
    public DateTime IssuedAt { get; private set; }

    public IReadOnlyCollection<QuoteRevisionLine> Lines => _lines.AsReadOnly();
    public decimal SubTotal => _lines.Sum(l => l.Amount);

    internal static QuoteRevision Of(Quote quote)
    {
        var revision = new QuoteRevision
        {
            Id = Guid.NewGuid(),
            QuoteId = quote.Id,
            Version = quote.Version,
            Title = quote.Title,
            Total = quote.Total,
            VatPercent = quote.VatRate.Percent,
            ValidUntil = quote.ValidUntil,
            DepositPercent = quote.DepositPercent,
            Notes = quote.Notes,
            IssuedAt = quote.IssuedAt
        };
        revision._lines.AddRange(quote.Lines.OrderBy(l => l.SortOrder)
            .Select(l => new QuoteRevisionLine(l.Label, l.Quantity, l.Unit, l.UnitPrice, l.Amount)));
        return revision;
    }
}

/// <summary>Ligne d'une ancienne version (valeurs figées).</summary>
public sealed record QuoteRevisionLine(string Label, decimal Quantity, string? Unit, decimal UnitPrice, decimal Amount);
