namespace YedPro.Application.Social;

/// <summary>
/// Dépôt de l'agrégat Publication (écriture) et de ses entités rattachées : photos, réactions, commentaires.
/// Réactions et commentaires se chargent un par un (jamais la collection entière).
/// </summary>
public interface IPostRepository
{
    Task<Post?> GetAsync(Guid id, CancellationToken ct = default);

    /// <summary>Publication visible par l'utilisateur (auteur non bloqué, dans les deux sens), sinon null.</summary>
    Task<Post?> GetVisibleAsync(Guid id, Guid viewerId, CancellationToken ct = default);

    /// <summary>Publication avec ses photos (pour en ajouter à la suite).</summary>
    Task<Post?> GetWithPhotosAsync(Guid id, CancellationToken ct = default);

    Task<bool> ExistsAsync(Guid id, CancellationToken ct = default);
    Task<bool> IsVisibleAsync(Guid id, Guid viewerId, CancellationToken ct = default);

    void Add(Post post);

    /// <summary>
    /// Déclare nouvelles les photos ajoutées à une publication déjà enregistrée : leur identifiant étant fixé
    /// dès la création, EF les prendrait sinon pour des lignes existantes à mettre à jour.
    /// </summary>
    void AddPhotos(IEnumerable<PostPhoto> photos);

    /// <summary>
    /// Supprime la publication tout de suite, dans sa propre transaction : ses partages sans texte sont supprimés,
    /// ceux avec texte sont gardés sans l'original, le compteur de partages de l'original est mis à jour.
    /// </summary>
    Task DeleteAsync(Post post, CancellationToken ct = default);

    Task<PostLike?> GetReactionAsync(Guid postId, Guid userId, CancellationToken ct = default);
    void AddReaction(PostLike reaction);
    void RemoveReaction(PostLike reaction);

    /// <summary>Commentaire de la publication, chargé avec elle.</summary>
    Task<PostComment?> GetCommentAsync(Guid postId, Guid commentId, CancellationToken ct = default);

    /// <summary>Réponses rattachées à un commentaire (aucune pour une réponse).</summary>
    Task<IReadOnlyList<PostComment>> GetRepliesAsync(Guid commentId, CancellationToken ct = default);

    void AddComment(PostComment comment);
    void RemoveComments(IEnumerable<PostComment> comments);
}
