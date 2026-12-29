namespace YedPro.Application.Common.Abstractions;

/// <summary>
/// Variante de la notification push (système) quand elle doit différer de la notification de la cloche :
/// ex. un message affiché « Asma Daoud : Bonjour… », regroupé par conversation (Tag).
/// </summary>
public sealed record PushOptions(LocText? Title = null, LocText? Body = null, string? Tag = null,
    string Type = "notification", string Urgency = "normal", int TtlSeconds = 86400);

/// <summary>
/// Notifie un utilisateur : notification enregistrée dans sa langue (cloche), envoi temps réel
/// et notification push sur ses appareils abonnés (appli fermée).
/// </summary>
public interface INotificationService
{
    Task PushAsync(Guid userId, NotificationType type, LocText title, LocText? body = null,
        string? linkUrl = null, PushOptions? push = null);

    Task PushManyAsync(IReadOnlyCollection<Guid> userIds, NotificationType type, LocText title,
        LocText? body = null, string? linkUrl = null, PushOptions? push = null);
}
