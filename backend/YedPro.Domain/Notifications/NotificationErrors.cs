namespace YedPro.Domain.Notifications;

/// <summary>Règles des notifications et des abonnements push non respectées (messages traduits côté Angular).</summary>
public static class NotificationErrors
{
    /// <summary>Notification absente ou destinée à quelqu'un d'autre : 404 sans détail.</summary>
    public static readonly Error NotFound = Error.NotFound();

    public static readonly Error UnsupportedPushEndpoint = Error.Validation("Adresse de notification non prise en charge.");
    public static readonly Error InvalidPushKeys = Error.Validation("Clés de notification invalides.");
}
