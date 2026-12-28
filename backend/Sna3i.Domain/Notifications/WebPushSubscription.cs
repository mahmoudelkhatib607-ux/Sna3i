namespace Sna3i.Domain.Notifications;

/// <summary>
/// Abonnement aux notifications push d'un navigateur / téléphone (norme Web Push).
/// Un utilisateur a un abonnement par appareil où il a accepté les notifications.
/// </summary>
public class WebPushSubscription
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;

    /// <summary>Adresse du service push du navigateur (unique par appareil).</summary>
    public string Endpoint { get; set; } = string.Empty;
    /// <summary>Clé publique ECDH P-256 du navigateur (base64url).</summary>
    public string P256dh { get; set; } = string.Empty;
    /// <summary>Secret d'authentification (base64url).</summary>
    public string Auth { get; set; } = string.Empty;

    public string? UserAgent { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastSuccessAt { get; set; }
}
