namespace YedPro.Domain.Social;

/// <summary>Publication enregistrée par un utilisateur (« Enregistrements »).</summary>
public sealed class SavedPost
{
    private SavedPost() { } // EF Core

    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public Guid PostId { get; private set; }
    public Post Post { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }

    public static SavedPost Create(Guid userId, Guid postId, DateTime nowUtc) => new()
    {
        UserId = userId,
        PostId = postId,
        CreatedAt = nowUtc
    };
}
