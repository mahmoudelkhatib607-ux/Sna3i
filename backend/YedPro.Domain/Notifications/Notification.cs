namespace YedPro.Domain.Notifications;

/// <summary>
/// Notification in-app rattachée à un utilisateur (CDC §4.9), déjà rendue dans sa langue.
/// Seul changement possible après création : la lecture par son destinataire.
/// </summary>
public sealed class Notification : AggregateRoot<Guid>
{
    private Notification() { } // EF Core

    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;

    public NotificationType Type { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public string? Body { get; private set; }
    public string? LinkUrl { get; private set; }                // ex. /messages/{conversationId}
    public bool IsRead { get; private set; }
    public DateTime CreatedAt { get; private set; }

    /// <summary>Nouvelle notification non lue pour <paramref name="userId"/>.</summary>
    public static Notification Create(Guid userId, NotificationType type, string title, string? body,
        string? linkUrl, DateTime nowUtc) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Type = type,
        Title = title,
        Body = body,
        LinkUrl = linkUrl,
        IsRead = false,
        CreatedAt = nowUtc
    };

    public bool IsFor(Guid userId) => UserId == userId;

    /// <summary>Le destinataire a lu la notification (sans effet si elle l'était déjà).</summary>
    public void MarkRead() => IsRead = true;
}
