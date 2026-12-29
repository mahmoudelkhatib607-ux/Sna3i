namespace YedPro.Domain.Quotes;

/// <summary>Numéro lisible d'un devis, par artisan et par année : D2026-0007.</summary>
public sealed record QuoteReference
{
    private QuoteReference(string value) => Value = value;

    public string Value { get; }

    /// <summary>Numéro suivant pour un artisan qui a déjà émis <paramref name="issuedThisYear"/> devis cette année.</summary>
    public static QuoteReference Next(int year, int issuedThisYear) => new($"D{year}-{issuedThisYear + 1:0000}");

    public override string ToString() => Value;
}
