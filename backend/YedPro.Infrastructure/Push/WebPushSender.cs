using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace YedPro.Infrastructure.Push;

/// <summary>Clés VAPID du serveur (identifient YedPro auprès des services push des navigateurs).</summary>
public sealed record VapidKeys(string PublicKey, string PrivateKey, string Subject);

/// <summary>
/// Clés VAPID : lues dans la configuration (WebPush:PublicKey / PrivateKey / Subject, à fournir en
/// production par variables d'environnement), sinon générées au premier démarrage et gardées dans
/// App_Data/vapid-keys.json (hors dépôt). Changer de clés oblige les appareils à se réabonner.
/// </summary>
public class VapidKeyStore
{
    public VapidKeys Keys { get; }

    public VapidKeyStore(IConfiguration config, IWebHostEnvironment env, ILogger<VapidKeyStore> log)
    {
        var subject = config["WebPush:Subject"] ?? "mailto:contact@yedpro.tn";
        var pub = config["WebPush:PublicKey"];
        var priv = config["WebPush:PrivateKey"];
        if (!string.IsNullOrWhiteSpace(pub) && !string.IsNullOrWhiteSpace(priv))
        {
            Keys = new VapidKeys(pub, priv, subject);
            return;
        }

        var file = Path.Combine(env.ContentRootPath, "App_Data", "vapid-keys.json");
        if (File.Exists(file))
        {
            var saved = JsonSerializer.Deserialize<VapidKeys>(File.ReadAllText(file))!;
            Keys = saved with { Subject = subject };
            return;
        }

        using var ec = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var p = ec.ExportParameters(true);
        Keys = new VapidKeys(B64.Encode([0x04, .. p.Q.X!, .. p.Q.Y!]), B64.Encode(p.D!), subject);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllText(file, JsonSerializer.Serialize(Keys));
        log.LogInformation("Clés VAPID générées dans {File}.", file);
    }
}

public enum PushOutcome { Sent, Gone, Failed }

/// <summary>
/// Envoi d'une notification push chiffrée (RFC 8030 / 8291 « aes128gcm », authentification VAPID RFC 8292),
/// avec la cryptographie intégrée à .NET (ECDH P-256, HKDF, AES-GCM, ECDSA).
/// </summary>
public class WebPushSender
{
    private readonly HttpClient _http;
    private readonly VapidKeys _keys;
    private readonly ECDsa _signer;
    private readonly ConcurrentDictionary<string, (string Jwt, DateTime Until)> _jwtCache = new();

    public WebPushSender(HttpClient http, VapidKeyStore store)
    {
        _http = http;
        _keys = store.Keys;
        var pub = B64.Decode(_keys.PublicKey);
        _signer = ECDsa.Create(new ECParameters
        {
            Curve = ECCurve.NamedCurves.nistP256,
            D = B64.Decode(_keys.PrivateKey),
            Q = new ECPoint { X = pub[1..33], Y = pub[33..65] }
        });
    }

    public string PublicKey => _keys.PublicKey;

    /// <param name="ttlSeconds">Durée de garde par le service push si l'appareil est éteint.</param>
    /// <param name="urgency">"very-low", "low", "normal" ou "high" (appels, messages).</param>
    /// <param name="topic">Une notification en attente avec le même sujet est remplacée (≤ 32 caractères).</param>
    public async Task<(PushOutcome Outcome, int Status)> SendAsync(string endpoint, string p256dh, string auth,
        string payload, int ttlSeconds, string urgency, string? topic, CancellationToken ct)
    {
        var body = Encrypt(B64.Decode(p256dh), B64.Decode(auth), Encoding.UTF8.GetBytes(payload));
        using var req = new HttpRequestMessage(HttpMethod.Post, endpoint) { Content = new ByteArrayContent(body) };
        req.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        req.Content.Headers.ContentEncoding.Add("aes128gcm");
        req.Headers.TryAddWithoutValidation("TTL", ttlSeconds.ToString());
        req.Headers.TryAddWithoutValidation("Urgency", urgency);
        if (!string.IsNullOrEmpty(topic)) req.Headers.TryAddWithoutValidation("Topic", topic);
        var audience = new Uri(endpoint).GetLeftPart(UriPartial.Authority);
        req.Headers.TryAddWithoutValidation("Authorization", $"vapid t={Jwt(audience)}, k={_keys.PublicKey}");

        using var res = await _http.SendAsync(req, ct);
        var status = (int)res.StatusCode;
        if (res.IsSuccessStatusCode) return (PushOutcome.Sent, status);
        // 404 / 410 : abonnement expiré ou retiré par l'utilisateur.
        if (res.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone) return (PushOutcome.Gone, status);
        return (PushOutcome.Failed, status);
    }

    /// <summary>Jeton VAPID (JWT ES256) pour un service push, réutilisé ~1 h.</summary>
    private string Jwt(string audience)
    {
        if (_jwtCache.TryGetValue(audience, out var c) && c.Until > DateTime.UtcNow) return c.Jwt;
        var exp = DateTimeOffset.UtcNow.AddHours(12).ToUnixTimeSeconds();
        var header = B64.Encode("""{"typ":"JWT","alg":"ES256"}"""u8.ToArray());
        var claims = B64.Encode(JsonSerializer.SerializeToUtf8Bytes(new { aud = audience, exp, sub = _keys.Subject }));
        var unsigned = $"{header}.{claims}";
        var sig = _signer.SignData(Encoding.ASCII.GetBytes(unsigned), HashAlgorithmName.SHA256,
            DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
        var jwt = $"{unsigned}.{B64.Encode(sig)}";
        _jwtCache[audience] = (jwt, DateTime.UtcNow.AddHours(1));
        return jwt;
    }

    /// <summary>Chiffrement « aes128gcm » d'un message pour un abonnement (RFC 8291), un seul enregistrement.</summary>
    public static byte[] Encrypt(byte[] uaPublic, byte[] authSecret, byte[] plaintext, byte[]? salt = null, ECDiffieHellman? serverKey = null)
    {
        if (uaPublic.Length != 65 || uaPublic[0] != 0x04) throw new ArgumentException("Clé p256dh invalide.");
        if (authSecret.Length < 16) throw new ArgumentException("Secret auth invalide.");

        using var owned = serverKey is null ? ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256) : null;
        var asKey = serverKey ?? owned!;
        var q = asKey.ExportParameters(false).Q;
        byte[] asPublic = [0x04, .. q.X!, .. q.Y!];

        using var ua = ECDiffieHellman.Create(new ECParameters
        {
            Curve = ECCurve.NamedCurves.nistP256,
            Q = new ECPoint { X = uaPublic[1..33], Y = uaPublic[33..65] }
        });
        var ecdhSecret = asKey.DeriveRawSecretAgreement(ua.PublicKey);

        // IKM = HKDF(sel = auth_secret, ecdh_secret, "WebPush: info" 0x00 ua_public as_public, 32)
        byte[] keyInfo = [.. "WebPush: info"u8, 0x00, .. uaPublic, .. asPublic];
        var ikm = HKDF.DeriveKey(HashAlgorithmName.SHA256, ecdhSecret, 32, authSecret, keyInfo);

        salt ??= RandomNumberGenerator.GetBytes(16);
        var cek = HKDF.DeriveKey(HashAlgorithmName.SHA256, ikm, 16, salt, [.. "Content-Encoding: aes128gcm"u8, 0x00]);
        var nonce = HKDF.DeriveKey(HashAlgorithmName.SHA256, ikm, 12, salt, [.. "Content-Encoding: nonce"u8, 0x00]);

        // Dernier (et unique) enregistrement : délimiteur 0x02, sans remplissage.
        byte[] padded = [.. plaintext, 0x02];
        var cipher = new byte[padded.Length];
        var tag = new byte[16];
        using (var aes = new AesGcm(cek, 16)) aes.Encrypt(nonce, padded, cipher, tag);

        const int rs = 4096;
        if (padded.Length + 16 > rs) throw new ArgumentException("Message push trop long.");
        // En-tête : sel (16) | taille d'enregistrement (4, big-endian) | longueur de l'id (1) | id = clé publique serveur (65)
        byte[] header = [.. salt, 0x00, 0x00, 0x10, 0x00 /* rs = 4096 */, (byte)asPublic.Length, .. asPublic];
        return [.. header, .. cipher, .. tag];
    }
}

/// <summary>Base64 « URL » sans remplissage (format des clés Web Push).</summary>
public static class B64
{
    public static string Encode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    public static byte[] Decode(string s)
    {
        s = s.Trim().Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }

    public static bool TryDecode(string? s, out byte[] data)
    {
        data = [];
        if (string.IsNullOrWhiteSpace(s)) return false;
        try { data = Decode(s); return true; } catch (FormatException) { return false; }
    }
}
