namespace YedPro.Application.Messaging;

/// <summary>Nom et photo d'un interlocuteur.</summary>
public sealed record ContactCard(string FullName, string? AvatarUrl);

/// <summary>Informations d'autres contextes dont la messagerie a besoin pour décider (lecture seule).</summary>
public interface IMessagingLookups
{
    /// <summary>L'utilisateur s'il existe et a un profil artisan, sinon null.</summary>
    Task<ContactCard?> FindArtisanAsync(Guid artisanId, CancellationToken ct = default);

    /// <summary>La publication partagée en message existe-t-elle ?</summary>
    Task<bool> PostExistsAsync(Guid postId, CancellationToken ct = default);
}

/// <summary>Présence : dernière activité affichée « Actif il y a 5 min ».</summary>
public interface IPresenceStore
{
    /// <summary>Enregistre la dernière activité (mise à jour exécutée immédiatement).</summary>
    Task RecordLastSeenAsync(Guid userId, DateTime atUtc, CancellationToken ct = default);
}
