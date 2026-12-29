namespace YedPro.Domain.Notifications;

/// <summary>
/// Clés de chiffrement d'un abonnement push (RFC 8291), en base64url telles que données par le navigateur :
/// clé publique P-256 non compressée (65 octets, commençant par 0x04) et secret d'authentification (16 octets au moins).
/// </summary>
public sealed record PushKeys
{
    public const int PublicKeyLength = 65;
    public const int MinAuthSecretLength = 16;

    private PushKeys(string p256dh, string auth)
    {
        P256dh = p256dh;
        Auth = auth;
    }

    public string P256dh { get; }
    public string Auth { get; }

    public static Result<PushKeys> Create(string? p256dh, string? auth)
    {
        if (!TryDecodeBase64Url(p256dh, out var publicKey) || publicKey.Length != PublicKeyLength || publicKey[0] != 0x04
            || !TryDecodeBase64Url(auth, out var secret) || secret.Length < MinAuthSecretLength)
            return NotificationErrors.InvalidPushKeys;
        return new PushKeys(p256dh!, auth!);
    }

    /// <summary>Base64 « URL » sans remplissage (format des clés Web Push).</summary>
    private static bool TryDecodeBase64Url(string? s, out byte[] data)
    {
        data = [];
        if (string.IsNullOrWhiteSpace(s)) return false;
        s = s.Trim().Replace('-', '+').Replace('_', '/');
        try
        {
            data = Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
