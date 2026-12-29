namespace YedPro.Domain.Notifications;

/// <summary>
/// Abonnement aux notifications push d'un navigateur / téléphone (norme Web Push).
/// Un utilisateur a un abonnement par appareil où il a accepté les notifications ; l'adresse du service push
/// identifie l'appareil, et l'abonnement suit le dernier compte connecté sur cet appareil.
/// </summary>
public sealed class WebPushSubscription : AggregateRoot<Guid>
{
    /// <summary>Longueur maximale gardée de l'agent utilisateur du navigateur.</summary>
    public const int UserAgentMaxLength = 300;

    private WebPushSubscription() { } // EF Core

    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;

    /// <summary>Adresse du service push du navigateur (unique par appareil).</summary>
    public string Endpoint { get; private set; } = string.Empty;
    /// <summary>Clé publique ECDH P-256 du navigateur (base64url).</summary>
    public string P256dh { get; private set; } = string.Empty;
    /// <summary>Secret d'authentification (base64url).</summary>
    public string Auth { get; private set; } = string.Empty;

    public string? UserAgent { get; private set; }
    public DateTime CreatedAt { get; private set; }
    /// <summary>Dernier envoi accepté par le service push (mis à jour en masse par l'envoi des notifications).</summary>
    public DateTime? LastSuccessAt { get; private set; }

    /// <summary>Premier abonnement de cet appareil.</summary>
    public static WebPushSubscription Create(Guid userId, PushEndpoint endpoint, PushKeys keys, string? userAgent,
        DateTime nowUtc) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Endpoint = endpoint.Value,
        P256dh = keys.P256dh,
        Auth = keys.Auth,
        UserAgent = Truncate(userAgent),
        CreatedAt = nowUtc
    };

    /// <summary>
    /// Le même appareil se réabonne (clés renouvelées), éventuellement depuis un autre compte :
    /// l'abonnement est rattaché au compte connecté.
    /// </summary>
    public void Renew(Guid userId, PushKeys keys, string? userAgent)
    {
        UserId = userId;
        P256dh = keys.P256dh;
        Auth = keys.Auth;
        UserAgent = Truncate(userAgent);
    }

    public bool BelongsTo(Guid userId) => UserId == userId;

    private static string? Truncate(string? userAgent) =>
        userAgent is { Length: > UserAgentMaxLength } ? userAgent[..UserAgentMaxLength] : userAgent;
}
