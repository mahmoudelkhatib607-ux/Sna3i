namespace Sna3i.Domain.Social;

/// <summary>J'aime sur une publication (clé composite Post+User).</summary>
public class PostLike
{
    public Guid PostId { get; set; }
    public Post Post { get; set; } = null!;
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>Type de réaction (J'aime par défaut).</summary>
    public ReactionType Reaction { get; set; } = ReactionType.Like;
}
