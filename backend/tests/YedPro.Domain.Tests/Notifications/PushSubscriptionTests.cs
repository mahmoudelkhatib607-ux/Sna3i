using YedPro.Domain.Notifications;

namespace YedPro.Domain.Tests.Notifications;

public class PushSubscriptionTests
{
    private static readonly DateTime Now = new(2026, 12, 29, 10, 0, 0, DateTimeKind.Utc);
    private const string Endpoint = "https://fcm.googleapis.com/fcm/send/abc123";

    private static string Base64Url(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    /// <summary>Clé publique P-256 non compressée : 0x04 suivi de 64 octets.</summary>
    private static string PublicKey(byte first = 0x04, int length = 65)
    {
        var key = new byte[length];
        for (var i = 0; i < length; i++) key[i] = (byte)(i * 7 + 3);
        key[0] = first;
        return Base64Url(key);
    }

    private static string Secret(int length = 16) => Base64Url(Enumerable.Range(1, length).Select(i => (byte)(i * 13)).ToArray());

    private static PushKeys Keys() => PushKeys.Create(PublicKey(), Secret()).Value;

    private static PushEndpoint ValidEndpoint() => PushEndpoint.Create(Endpoint, []).Value;

    // ---------- Adresse du service push ----------

    [Theory]
    [InlineData("https://fcm.googleapis.com/fcm/send/x")]
    [InlineData("https://updates.push.services.mozilla.com/wpush/v2/x")]
    [InlineData("https://web.push.apple.com/QGx")]
    [InlineData("https://wns2-par02p.notify.windows.com/w/?token=x")]
    [InlineData("https://FCM.GoogleApis.com/fcm/send/x")]
    public void Les_services_push_des_navigateurs_sont_acceptes(string endpoint)
    {
        var result = PushEndpoint.Create(endpoint, []);
        Assert.True(result.IsSuccess);
        Assert.Equal(endpoint, result.Value.Value);
    }

    [Theory]
    [InlineData("http://fcm.googleapis.com/fcm/send/x")]          // pas en HTTPS
    [InlineData("https://push.exemple.test/abc")]                 // hôte inconnu
    [InlineData("https://evilfcm.googleapis.com.attacker.test/x")] // faux sous-domaine
    [InlineData("https://notfcm.googleapis.com.evil/x")]
    [InlineData("/fcm/send/x")]                                   // adresse relative
    [InlineData("")]
    [InlineData(null)]
    public void Une_adresse_non_prise_en_charge_est_refusee(string? endpoint)
    {
        Assert.Equal(NotificationErrors.UnsupportedPushEndpoint, PushEndpoint.Create(endpoint, []).Error);
    }

    [Fact]
    public void Une_adresse_trop_longue_est_refusee()
    {
        var endpoint = "https://fcm.googleapis.com/" + new string('a', PushEndpoint.MaxLength);
        Assert.Equal(NotificationErrors.UnsupportedPushEndpoint, PushEndpoint.Create(endpoint, []).Error);
    }

    [Fact]
    public void Un_hote_ajoute_par_configuration_est_accepte_avec_ses_sous_domaines()
    {
        string[] extra = ["push.exemple.test"];
        Assert.True(PushEndpoint.Create("https://push.exemple.test/abc", extra).IsSuccess);
        Assert.True(PushEndpoint.Create("https://eu.push.exemple.test/abc", extra).IsSuccess);
        Assert.False(PushEndpoint.Create("https://autre.test/abc", extra).IsSuccess);
    }

    // ---------- Clés ----------

    [Fact]
    public void Des_cles_valides_sont_gardees_telles_quelles()
    {
        var p256dh = PublicKey();
        var auth = Secret(16);
        var keys = PushKeys.Create(p256dh, auth).Value;
        Assert.Equal(p256dh, keys.P256dh);
        Assert.Equal(auth, keys.Auth);
    }

    [Fact]
    public void Le_remplissage_base64_est_facultatif()
    {
        var padded = Convert.ToBase64String(Enumerable.Range(0, 16).Select(i => (byte)i).ToArray());
        Assert.True(PushKeys.Create(PublicKey(), padded).IsSuccess);
    }

    [Theory]
    [InlineData("abc", "def")]
    [InlineData(null, null)]
    [InlineData("", "")]
    [InlineData("!!!pas du base64!!!", "AAAAAAAAAAAAAAAAAAAAAA")]
    public void Des_cles_illisibles_sont_refusees(string? p256dh, string? auth)
    {
        Assert.Equal(NotificationErrors.InvalidPushKeys, PushKeys.Create(p256dh, auth).Error);
    }

    [Fact]
    public void La_cle_publique_doit_etre_un_point_P256_non_compresse()
    {
        Assert.False(PushKeys.Create(PublicKey(first: 0x02), Secret()).IsSuccess);
        Assert.False(PushKeys.Create(PublicKey(length: 64), Secret()).IsSuccess);
        Assert.False(PushKeys.Create(PublicKey(length: 66), Secret()).IsSuccess);
    }

    [Fact]
    public void Le_secret_doit_faire_au_moins_16_octets()
    {
        Assert.False(PushKeys.Create(PublicKey(), Secret(15)).IsSuccess);
        Assert.True(PushKeys.Create(PublicKey(), Secret(32)).IsSuccess);
    }

    // ---------- Abonnement ----------

    [Fact]
    public void Un_appareil_s_abonne()
    {
        var user = Guid.NewGuid();
        var keys = Keys();
        var sub = WebPushSubscription.Create(user, ValidEndpoint(), keys, "Mozilla/5.0", Now);

        Assert.NotEqual(Guid.Empty, sub.Id);
        Assert.Equal(user, sub.UserId);
        Assert.Equal(Endpoint, sub.Endpoint);
        Assert.Equal(keys.P256dh, sub.P256dh);
        Assert.Equal(keys.Auth, sub.Auth);
        Assert.Equal("Mozilla/5.0", sub.UserAgent);
        Assert.Equal(Now, sub.CreatedAt);
        Assert.Null(sub.LastSuccessAt);
        Assert.True(sub.BelongsTo(user));
    }

    [Fact]
    public void L_agent_utilisateur_est_tronque_a_300_caracteres()
    {
        var sub = WebPushSubscription.Create(Guid.NewGuid(), ValidEndpoint(), Keys(), new string('x', 500), Now);
        Assert.Equal(WebPushSubscription.UserAgentMaxLength, sub.UserAgent!.Length);
    }

    [Fact]
    public void Un_agent_utilisateur_vide_est_garde_vide()
    {
        var sub = WebPushSubscription.Create(Guid.NewGuid(), ValidEndpoint(), Keys(), "", Now);
        Assert.Equal("", sub.UserAgent);
    }

    [Fact]
    public void L_abonnement_suit_le_dernier_compte_connecte_sur_l_appareil()
    {
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();
        var sub = WebPushSubscription.Create(first, ValidEndpoint(), Keys(), "Ancien", Now);
        var renewed = PushKeys.Create(PublicKey(), Secret(20)).Value;

        sub.Renew(second, renewed, "Nouveau");

        Assert.Equal(second, sub.UserId);
        Assert.False(sub.BelongsTo(first));
        Assert.Equal(renewed.Auth, sub.Auth);
        Assert.Equal("Nouveau", sub.UserAgent);
        Assert.Equal(Endpoint, sub.Endpoint);
        Assert.Equal(Now, sub.CreatedAt);
    }
}
