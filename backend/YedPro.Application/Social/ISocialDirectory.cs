namespace YedPro.Application.Social;

/// <summary>Nom et photo d'un utilisateur, affichés avec ce qu'il publie (commentaire, story).</summary>
public sealed record SocialUserCard(string FullName, string? AvatarUrl);

/// <summary>Informations sur les personnes, vues du réseau social.</summary>
public interface ISocialDirectory
{
    Task<SocialUserCard> GetCardAsync(Guid userId, CancellationToken ct = default);

    /// <summary>
    /// Parmi les personnes mentionnées, celles à prévenir : comptes existants, sans blocage avec l'auteur
    /// (dans un sens ou dans l'autre), dans l'ordre de la base.
    /// </summary>
    Task<IReadOnlyList<Guid>> FindMentionableAsync(Guid authorId, IReadOnlyCollection<Guid> mentionedIds,
        CancellationToken ct = default);
}
