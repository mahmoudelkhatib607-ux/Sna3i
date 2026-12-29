namespace YedPro.Domain.Quotes;

/// <summary>Taux de TVA tunisien applicable à un devis : 0, 7, 13 ou 19 %.</summary>
public sealed record VatRate
{
    public static readonly IReadOnlyList<decimal> Allowed = [0m, 7m, 13m, 19m];

    private VatRate(decimal percent) => Percent = percent;

    /// <summary>Taux en pourcentage (19 pour 19 %).</summary>
    public decimal Percent { get; }

    public static Result<VatRate> Create(decimal percent) =>
        Allowed.Contains(percent) ? new VatRate(percent) : QuoteErrors.InvalidVatRate;

    /// <summary>Relecture d'une valeur déjà validée (base de données).</summary>
    public static VatRate FromPersisted(decimal percent) => new(percent);

    /// <summary>Montant de TVA sur un sous-total HT, arrondi au millime près (2 décimales).</summary>
    public decimal AmountOn(decimal subTotal) => Math.Round(subTotal * Percent / 100m, 2);

    public override string ToString() => $"{Percent} %";
}
