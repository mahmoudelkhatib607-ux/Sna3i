using YedPro.Domain.Artisans;

namespace YedPro.Domain.Tests.Artisans;

public class ProfileViewTests
{
    [Fact]
    public void La_visite_est_datee_du_jour_a_Tunis()
    {
        var artisan = Guid.NewGuid();
        // 23:30 UTC le 28 = 00:30 le 29 à Tunis (UTC+1).
        var lateEvening = new DateTime(2026, 12, 28, 23, 30, 0, DateTimeKind.Utc);

        var view = ProfileView.Record(artisan, "visiteur", lateEvening);

        Assert.Equal(artisan, view.ArtisanId);
        Assert.Equal("visiteur", view.VisitorKey);
        Assert.Equal(new DateOnly(2026, 12, 29), view.Day);
        Assert.Equal(lateEvening, view.ViewedAt);
    }

    [Fact]
    public void Un_visiteur_connecte_est_reconnu_par_son_id()
    {
        var viewer = Guid.NewGuid();

        Assert.Equal(viewer.ToString("N"), ProfileView.VisitorKeyFor(viewer, "127.0.0.1|Firefox"));
    }

    [Fact]
    public void Un_visiteur_anonyme_est_reconnu_par_une_empreinte_hachee()
    {
        var key = ProfileView.VisitorKeyFor(null, "127.0.0.1|Firefox");

        Assert.StartsWith("a:", key);
        Assert.Equal(34, key.Length);
        Assert.DoesNotContain("127.0.0.1", key);
        Assert.Equal(key, ProfileView.VisitorKeyFor(null, "127.0.0.1|Firefox"));
        Assert.NotEqual(key, ProfileView.VisitorKeyFor(null, "127.0.0.1|Chrome"));
        // Même calcul qu'avant la refactorisation : 32 premiers caractères hexadécimaux (majuscules) du SHA-256.
        var expected = "a:" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes("127.0.0.1|Firefox")))[..32];
        Assert.Equal(expected, key);
    }

    [Fact]
    public void Une_visite_sans_visiteur_est_une_erreur_de_programmation()
    {
        Assert.Throws<DomainException>(() => ProfileView.Record(Guid.NewGuid(), "", DateTime.UtcNow));
    }
}

public class DashboardPeriodTests
{
    // 23:30 UTC le 28 décembre = 00:30 le 29 à Tunis.
    private static readonly DateTime LateEvening = new(2026, 12, 28, 23, 30, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData(7, 7)]
    [InlineData(30, 30)]
    [InlineData(90, 90)]
    [InlineData(0, 30)]
    [InlineData(14, 30)]
    [InlineData(-7, 30)]
    public void Duree_de_7_30_ou_90_jours_sinon_30(int requested, int expected)
    {
        Assert.Equal(expected, DashboardPeriod.EndingAt(LateEvening, requested).Days);
    }

    [Fact]
    public void La_periode_se_termine_aujourd_hui_a_Tunis()
    {
        var period = DashboardPeriod.EndingAt(LateEvening, 7);

        Assert.Equal(new DateOnly(2026, 12, 23), period.From);           // 23 → 29 inclus
        Assert.Equal(new DateOnly(2026, 12, 16), period.PreviousFrom);   // 7 jours avant
        Assert.Equal(7, period.EachDay().Count());
        Assert.Equal(new DateOnly(2026, 12, 23), period.EachDay().First());
        Assert.Equal(new DateOnly(2026, 12, 29), period.EachDay().Last());
    }

    [Fact]
    public void Les_bornes_UTC_sont_minuit_a_Tunis()
    {
        var period = DashboardPeriod.EndingAt(LateEvening, 7);

        Assert.Equal(new DateTime(2026, 12, 22, 23, 0, 0, DateTimeKind.Utc), period.FromUtc);
        Assert.Equal(new DateTime(2026, 12, 15, 23, 0, 0, DateTimeKind.Utc), period.PreviousFromUtc);
    }
}

public class ResponseTimeTests
{
    private static readonly Guid Artisan = Guid.NewGuid();
    private static readonly DateTime Now = new(2026, 12, 28, 12, 0, 0, DateTimeKind.Utc);

    private static ExchangedMessage Msg(Guid conversation, Guid sender, int minutesAgo) =>
        new(conversation, sender, Now.AddMinutes(-minutesAgo));

    [Fact]
    public void Sans_message_rien_a_mesurer()
    {
        var measure = ResponseTime.Measure([], Artisan, Now);

        Assert.Equal(new ResponseTime(0, 0, null), measure);
        Assert.Equal(0, measure.Rate);
        Assert.Null(measure.Label);
        Assert.False(measure.Fast);
    }

    [Fact]
    public void Le_delai_court_du_premier_message_client_sans_reponse_a_la_reponse()
    {
        var conv = Guid.NewGuid();
        var client = Guid.NewGuid();

        var measure = ResponseTime.Measure(
        [
            Msg(conv, client, 100), Msg(conv, client, 90), // l'attente commence au premier message
            Msg(conv, Artisan, 70),                        // réponse 30 min après
            Msg(conv, Artisan, 60)                         // pas d'attente en cours : ignoré
        ], Artisan, Now);

        Assert.Equal(1, measure.Answered);
        Assert.Equal(0, measure.Missed);
        Assert.Equal(30, measure.MedianMinutes);
    }

    [Fact]
    public void Une_reponse_apres_24_h_ou_une_attente_ouverte_depuis_24_h_est_manquee()
    {
        var late = Guid.NewGuid();
        var open = Guid.NewGuid();
        var recent = Guid.NewGuid();
        var client = Guid.NewGuid();

        var measure = ResponseTime.Measure(
        [
            Msg(late, client, 3000), Msg(late, Artisan, 3000 - 24 * 60 - 1),
            Msg(open, client, 24 * 60 + 5),
            Msg(recent, client, 10)                        // en attente depuis peu : ni répondu ni manqué
        ], Artisan, Now);

        Assert.Equal(0, measure.Answered);
        Assert.Equal(2, measure.Missed);
        Assert.Null(measure.MedianMinutes);
    }

    [Fact]
    public void Mediane_paire_et_badge_repond_vite()
    {
        var client = Guid.NewGuid();
        var messages = new[] { 10, 20, 40, 50 }.SelectMany(delay =>
        {
            var conv = Guid.NewGuid();
            return new[] { Msg(conv, client, 500), Msg(conv, Artisan, 500 - delay) };
        });

        var measure = ResponseTime.Measure(messages, Artisan, Now);

        Assert.Equal(4, measure.Answered);
        Assert.Equal(30, measure.MedianMinutes);
        Assert.Equal(100, measure.Rate);
        Assert.Equal("Répond généralement en moins d'une heure", measure.Label);
        Assert.True(measure.Fast);
    }

    [Theory]
    [InlineData(2, 0, 30.0, null)]
    [InlineData(3, 0, 60.0, "Répond généralement en moins d'une heure")]
    [InlineData(3, 0, 180.0, "Répond généralement en quelques heures")]
    [InlineData(3, 0, 1440.0, "Répond généralement en un jour")]
    [InlineData(3, 0, 1441.0, "Répond généralement en quelques jours")]
    public void Libelle_public_a_partir_de_3_reponses(int answered, int missed, double median, string? expected)
    {
        Assert.Equal(expected, new ResponseTime(answered, missed, median).Label);
    }

    [Fact]
    public void Le_badge_demande_80_pourcent_de_reponses()
    {
        Assert.Equal(75, new ResponseTime(3, 1, 10).Rate);
        Assert.False(new ResponseTime(3, 1, 10).Fast);
        Assert.True(new ResponseTime(4, 1, 10).Fast);   // 80 %
        Assert.False(new ResponseTime(4, 0, 61).Fast);  // médiane > 1 h
    }
}
