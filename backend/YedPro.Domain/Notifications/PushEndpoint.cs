namespace YedPro.Domain.Notifications;

/// <summary>
/// Adresse du service push d'un navigateur : HTTPS, au plus <see cref="MaxLength"/> caractères, et uniquement
/// chez un service push connu (Chrome/Edge/Opera via FCM, Firefox, Safari, Windows) ou un hôte ajouté par
/// configuration. On n'envoie jamais de requête vers une autre adresse (sinon un abonnement forgé ferait
/// appeler n'importe quel serveur).
/// </summary>
public sealed record PushEndpoint
{
    public const int MaxLength = 800;

    /// <summary>Services push des navigateurs (un sous-domaine de ces hôtes est aussi accepté).</summary>
    public static readonly IReadOnlyList<string> KnownHosts =
    [
        "fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com",
        "push.apple.com", "notify.windows.com"
    ];

    private PushEndpoint(string value) => Value = value;

    public string Value { get; }

    /// <param name="endpoint">Adresse donnée par le navigateur.</param>
    /// <param name="extraHosts">Hôtes autorisés en plus des services connus.</param>
    public static Result<PushEndpoint> Create(string? endpoint, IEnumerable<string> extraHosts)
    {
        if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps
            || endpoint.Length > MaxLength || !IsAllowedHost(uri.Host, extraHosts))
            return NotificationErrors.UnsupportedPushEndpoint;
        return new PushEndpoint(endpoint);
    }

    /// <summary>Hôte connu (ou configuré), ou l'un de ses sous-domaines ; sans tenir compte de la casse.</summary>
    public static bool IsAllowedHost(string host, IEnumerable<string> extraHosts) =>
        KnownHosts.Concat(extraHosts).Any(h => host.Equals(h, StringComparison.OrdinalIgnoreCase)
            || host.EndsWith("." + h, StringComparison.OrdinalIgnoreCase));

    public override string ToString() => Value;
}
