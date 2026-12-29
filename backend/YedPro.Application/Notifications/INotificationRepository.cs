namespace YedPro.Application.Notifications;

/// <summary>Dépôt des notifications (écriture : lecture par le destinataire).</summary>
public interface INotificationRepository
{
    /// <summary>Notification de cet utilisateur ; null si elle n'existe pas ou appartient à quelqu'un d'autre.</summary>
    Task<Notification?> GetForUserAsync(Guid notificationId, Guid userId, CancellationToken ct = default);

    /// <summary>Marque comme lues toutes les notifications non lues de l'utilisateur (en une requête, immédiatement).</summary>
    Task MarkAllReadAsync(Guid userId, CancellationToken ct = default);
}
