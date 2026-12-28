namespace Sna3i.Api.Models;

/// <summary>J'aime sur une publication (clé composite Post+User).</summary>
public class PostLike
{
    public Guid PostId { get; set; }
    public Post Post { get; set; } = null!;
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>Type de réaction (J'aime par défaut).</summary>
    public Enums.ReactionType Reaction { get; set; } = Enums.ReactionType.Like;
}
