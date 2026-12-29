namespace YedPro.Domain.Social;

/// <summary>Réaction d'un utilisateur sur une publication (une seule par personne : clé composite Post+User).</summary>
public sealed class PostLike
{
    private PostLike() { } // EF Core

    public Guid PostId { get; private set; }
    public Post Post { get; private set; } = null!;
    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }
    /// <summary>Type de réaction (J'aime par défaut).</summary>
    public ReactionType Reaction { get; private set; } = ReactionType.Like;

    /// <summary>Créée par <see cref="Post"/>, qui tient le compteur de réactions à jour.</summary>
    internal static PostLike Create(Guid postId, Guid userId, ReactionType reaction, DateTime nowUtc) => new()
    {
        PostId = postId,
        UserId = userId,
        Reaction = reaction,
        CreatedAt = nowUtc
    };

    internal void ChangeTo(ReactionType reaction) => Reaction = reaction;
}
