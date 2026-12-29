using YedPro.Domain.Artisans;

namespace YedPro.Domain.Tests.Artisans;

public class ArtisanProfileTests
{
    private static ArtisanProfile Profile() => new() { UserId = Guid.NewGuid() };

    [Fact]
    public void L_artisan_met_a_jour_sa_presentation()
    {
        var profile = Profile();

        profile.UpdateDetails("Plombier chauffagiste", 7, Availability.Busy, acceptsUrgent: true, cityId: null, tradeIds: null);

        Assert.Equal("Plombier chauffagiste", profile.Bio);
        Assert.Equal(7, profile.YearsExperience);
        Assert.Equal(Availability.Busy, profile.Availability);
        Assert.True(profile.AcceptsUrgent);
        Assert.Empty(profile.ArtisanTrades);
    }

    [Fact]
    public void L_urgence_n_est_changee_que_si_elle_est_fournie()
    {
        var profile = Profile();
        profile.UpdateDetails(null, 1, Availability.Available, acceptsUrgent: true, cityId: null, tradeIds: null);

        profile.UpdateDetails(null, 2, Availability.Available, acceptsUrgent: null, cityId: null, tradeIds: null);

        Assert.True(profile.AcceptsUrgent);
        Assert.Equal(2, profile.YearsExperience);
    }

    [Fact]
    public void Changer_de_ville_demande_le_compte_de_l_artisan()
    {
        var profile = Profile();

        Assert.Throws<InvalidOperationException>(() =>
            profile.UpdateDetails(null, 1, Availability.Available, acceptsUrgent: null, cityId: 3, tradeIds: null));
    }

    [Fact]
    public void Les_metiers_sont_remplaces_sans_doublon()
    {
        var profile = Profile();
        profile.ReplaceTrades([1, 2]);

        profile.UpdateDetails(null, 1, Availability.Available, acceptsUrgent: null, cityId: null, tradeIds: [5, 7, 5]);

        Assert.Equal([5, 7], profile.ArtisanTrades.Select(t => t.TradeId));
        Assert.All(profile.ArtisanTrades, t => Assert.Equal(profile.UserId, t.ArtisanProfileUserId));
    }

    [Fact]
    public void Sans_liste_de_metiers_les_metiers_restent()
    {
        var profile = Profile();
        profile.ReplaceTrades([1, 2]);

        profile.UpdateDetails(null, 1, Availability.Available, acceptsUrgent: null, cityId: null, tradeIds: null);

        Assert.Equal([1, 2], profile.ArtisanTrades.Select(t => t.TradeId));
    }

    [Fact]
    public void La_note_affichee_suit_le_resume_des_avis()
    {
        var profile = Profile();

        profile.ApplyRating(RatingSummary.WithNewRating(existingSum: 9, existingCount: 2, rating: 5));

        Assert.Equal(4.7, profile.AverageRating);
        Assert.Equal(3, profile.ReviewsCount);
    }

    [Fact]
    public void Le_badge_verifie_est_date()
    {
        var profile = Profile();
        var now = new DateTime(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);

        profile.Verify(now);

        Assert.True(profile.IsVerified);
        Assert.Equal(now, profile.VerifiedAt);
    }
}

public class RatingSummaryTests
{
    [Fact]
    public void Aucun_avis_donne_zero()
    {
        var summary = RatingSummary.FromTotals(0, 0);

        Assert.Equal(0, summary.Average);
        Assert.Equal(0, summary.Count);
        Assert.Same(RatingSummary.None, summary);
    }

    [Theory]
    [InlineData(5, 1, 5.0)]
    [InlineData(9, 2, 4.5)]
    [InlineData(14, 3, 4.7)]   // 4,666… → 4,7
    [InlineData(13, 3, 4.3)]   // 4,333… → 4,3
    [InlineData(17, 4, 4.2)]   // 4,25 → 4,2 (arrondi bancaire, comme Math.Round)
    public void La_moyenne_est_arrondie_au_dixieme(long sum, int count, double expected)
    {
        Assert.Equal(expected, RatingSummary.FromTotals(sum, count).Average);
    }

    [Fact]
    public void Un_nouvel_avis_compte_dans_la_moyenne()
    {
        var summary = RatingSummary.WithNewRating(existingSum: 0, existingCount: 0, rating: 4);

        Assert.Equal(4, summary.Average);
        Assert.Equal(1, summary.Count);
    }

    [Fact]
    public void Des_totaux_negatifs_sont_une_erreur_de_programmation()
    {
        Assert.Throws<DomainException>(() => RatingSummary.FromTotals(-1, 1));
        Assert.Throws<DomainException>(() => RatingSummary.FromTotals(1, -1));
    }
}
