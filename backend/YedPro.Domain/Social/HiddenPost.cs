namespace YedPro.Domain.Social;

/// <summary>Publication masquée par un utilisateur (« Masquer la publication ») : retirée de son fil.</summary>
public sealed class HiddenPost
{
    private HiddenPost() { } // EF Core

    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public Guid PostId { get; private set; }
    public Post Post { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }

    public static HiddenPost Create(Guid userId, Guid postId, DateTime nowUtc) => new()
    {
        UserId = userId,
        PostId = postId,
        CreatedAt = nowUtc
    };
}
