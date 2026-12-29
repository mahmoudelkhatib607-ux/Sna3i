namespace YedPro.Domain.Social;

/// <summary>Commentaire sur une publication (créé et retiré par <see cref="Post"/>, qui tient le compteur à jour).</summary>
public sealed class PostComment
{
    private PostComment() { } // EF Core

    public Guid Id { get; private set; }
    public Guid PostId { get; private set; }
    public Post Post { get; private set; } = null!;
    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public string Body { get; private set; } = string.Empty;
    public DateTime CreatedAt { get; private set; }

    internal static PostComment Create(Guid postId, Guid userId, string body, DateTime nowUtc) => new()
    {
        Id = Guid.NewGuid(),
        PostId = postId,
        UserId = userId,
        Body = body,
        CreatedAt = nowUtc
    };
}
