namespace YedPro.Domain.Tests.Quotes;

public class VatRateAndReferenceTests
{
    [Theory]
    [InlineData(0)]
    [InlineData(7)]
    [InlineData(13)]
    [InlineData(19)]
    public void Les_taux_tunisiens_sont_acceptes(decimal percent)
    {
        var rate = VatRate.Create(percent);
        Assert.True(rate.IsSuccess);
        Assert.Equal(percent, rate.Value.Percent);
    }

    [Theory]
    [InlineData(5)]
    [InlineData(18)]
    [InlineData(-7)]
    public void Un_autre_taux_est_refuse(decimal percent)
    {
        var rate = VatRate.Create(percent);
        Assert.True(rate.IsFailure);
        Assert.Equal(QuoteErrors.InvalidVatRate, rate.Error);
    }

    [Fact]
    public void Deux_taux_identiques_sont_egaux() =>
        Assert.Equal(VatRate.Create(19m).Value, VatRate.Create(19.00m).Value);

    [Fact]
    public void La_tva_est_arrondie_a_deux_decimales() =>
        Assert.Equal(6.42m, VatRate.Create(19m).Value.AmountOn(33.80m)); // 6,422 → 6,42

    [Theory]
    [InlineData(2026, 0, "D2026-0001")]
    [InlineData(2026, 6, "D2026-0007")]
    [InlineData(2027, 1234, "D2027-1235")]
    public void Le_numero_suit_les_devis_de_l_annee(int year, int issued, string expected) =>
        Assert.Equal(expected, QuoteReference.Next(year, issued).Value);
}
