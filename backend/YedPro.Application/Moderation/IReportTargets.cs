namespace YedPro.Application.Moderation;

/// <summary>Contenu visé : son auteur et un extrait lisible (titre de l'annonce, début du texte).</summary>
public sealed record ReportTarget(Guid AuthorId, string? Excerpt);

/// <summary>
/// Contenus et comptes visés par les signalements (contextes Social, Marketplace, Demandes et Utilisateurs) : existence, auteur,
/// et suppression du contenu décidée par l'administrateur.
/// </summary>
public interface IReportTargets
{
    /// <summary>La publication, le commentaire, l'annonce ou l'utilisateur visé existe-t-il ?</summary>
    Task<bool> ExistsAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default);

    /// <summary>Auteur du contenu, ou l'utilisateur signalé lui-même ; null si le contenu n'existe plus.</summary>
    Task<Guid?> FindAuthorAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default);

    /// <summary>Auteur et extrait du contenu, pour l'historique ; null si le contenu n'existe plus.</summary>
    Task<ReportTarget?> DescribeAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default);

    /// <summary>
    /// Supprime la publication si elle existe encore (avec ses partages sans texte) ; appliqué immédiatement,
    /// dans sa propre transaction.
    /// </summary>
    Task DeletePostAsync(Guid postId, CancellationToken ct = default);

    /// <summary>Supprime le commentaire s'il existe encore et décompte sa publication (enregistré avec la commande).</summary>
    Task DeleteCommentAsync(Guid commentId, CancellationToken ct = default);

    /// <summary>Supprime l'annonce si elle existe encore (enregistré avec la commande).</summary>
    Task DeleteListingAsync(Guid listingId, CancellationToken ct = default);

    /// <summary>Supprime la demande de travaux si elle existe encore (enregistré avec la commande) ; les discussions restent.</summary>
    Task DeleteJobRequestAsync(Guid jobRequestId, CancellationToken ct = default);

    /// <summary>Supprime la story si elle existe encore (enregistré avec la commande).</summary>
    Task DeleteStoryAsync(Guid storyId, CancellationToken ct = default);
}
