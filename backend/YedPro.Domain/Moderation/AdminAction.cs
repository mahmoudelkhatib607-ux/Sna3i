namespace YedPro.Domain.Moderation;

/// <summary>Ce qu'un administrateur a fait (historique du back-office).</summary>
public enum AdminActionKind
{
    UserSuspended = 0,
    UserReactivated = 1,
    UserWarned = 2,
    ArtisanVerified = 3,
    VerificationRejected = 4,
    ReviewHidden = 5,
    ReportDismissed = 6,
    PostDeleted = 7,
    CommentDeleted = 8,
    ListingDeleted = 9,
    ListingWithdrawn = 10,
    ListingRestored = 11,
    ArtisanFeatured = 12,
    ArtisanUnfeatured = 13,
    BroadcastSent = 14,
    CatalogAdded = 15,    // métier ou catégorie
    CatalogChanged = 16,
    CatalogRemoved = 17,
    StaffAdded = 18,
    StaffRemoved = 19,
    BannedWordAdded = 20,
    BannedWordRemoved = 21,
    DataExported = 22,
    JobRequestDeleted = 23,
    StoryDeleted = 24
}

/// <summary>
/// Ligne de l'historique du back-office : qui a fait quoi, sur quel compte, quand et pourquoi.
/// Écrite une fois, jamais modifiée ni supprimée (aucune méthode ne le permet). Le nom et le contenu visés sont
/// recopiés : la ligne reste lisible après leur suppression.
/// </summary>
public sealed class AdminAction : AggregateRoot<Guid>
{
    public const int MaxReasonLength = 300;
    public const int MaxSubjectLength = 200;
    public const int MaxNameLength = 200;

    private AdminAction() { } // EF Core

    public Guid AdminId { get; private set; }
    public ApplicationUser Admin { get; private set; } = null!;
    public AdminActionKind Kind { get; private set; }
    /// <summary>Compte concerné (auteur du contenu, artisan, personne suspendue…) ; null si le contenu n'existait plus.</summary>
    public Guid? UserId { get; private set; }
    public string? UserName { get; private set; }
    /// <summary>Contenu concerné : titre de l'annonce, extrait de la publication ou de l'avis.</summary>
    public string? Subject { get; private set; }
    public string? Reason { get; private set; }
    public DateTime CreatedAt { get; private set; }

    public static AdminAction Record(Guid adminId, AdminActionKind kind, Guid? userId, string? userName,
        string? subject, string? reason, DateTime nowUtc) => new()
    {
        Id = Guid.NewGuid(),
        AdminId = adminId,
        Kind = kind,
        UserId = userId,
        UserName = Clean(userName, MaxNameLength),
        Subject = Clean(subject, MaxSubjectLength),
        Reason = Clean(reason, MaxReasonLength),
        CreatedAt = nowUtc
    };

    /// <summary>
    /// Avertissement envoyé à un utilisateur, avec un motif qu'il pourra lire (il est notifié).
    /// On n'avertit ni soi-même ni un administrateur.
    /// </summary>
    public static Result<AdminAction> Warn(Guid adminId, Guid userId, string? userName, bool isAdministrator,
        string? reason, DateTime nowUtc)
    {
        if (userId == adminId || isAdministrator) return ReportErrors.CannotWarnAdmin;
        if (string.IsNullOrWhiteSpace(reason)) return ReportErrors.WarningReasonRequired;
        var action = Record(adminId, AdminActionKind.UserWarned, userId, userName, null, reason, nowUtc);
        action.Raise(new UserWarned(userId, action.Reason!, nowUtc));
        return action;
    }

    private static string? Clean(string? text, int max)
    {
        text = text?.Trim();
        if (string.IsNullOrEmpty(text)) return null;
        return text.Length > max ? text[..(max - 1)] + "…" : text;
    }
}

/// <summary>Un administrateur a averti un utilisateur (il reçoit une notification).</summary>
public sealed record UserWarned(Guid UserId, string Reason, DateTime OccurredAt) : IDomainEvent;
