namespace Sna3i.Domain.Social;

/// <summary>Publication masquée par un utilisateur (« Masquer la publication »).</summary>
public class HiddenPost
{
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public Guid PostId { get; set; }
    public Post Post { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
