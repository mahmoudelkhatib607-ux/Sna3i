using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

public record PostDto(
    Guid Id,
    Guid AuthorId,
    string AuthorName,
    string? AuthorAvatarUrl,
    bool AuthorVerified,
    string Description,
    string Trade,
    string City,
    DateTime CreatedAt,
    int LikesCount,
    int CommentsCount,
    bool LikedByMe,
    string[] Photos,
    string? Background)
{
    public int SharesCount { get; init; }
    /// <summary>Ma réaction (null = aucune).</summary>
    public ReactionType? MyReaction { get; init; }
    /// <summary>Les 3 réactions les plus fréquentes (icônes affichées à côté du compteur).</summary>
    public ReactionType[] TopReactions { get; init; } = Array.Empty<ReactionType>();
    public bool SavedByMe { get; init; }
    /// <summary>Publication d'origine si c'est un partage.</summary>
    public SharedPostDto? SharedPost { get; init; }
}

public record SharedPostDto(
    Guid Id,
    Guid AuthorId,
    string AuthorName,
    string? AuthorAvatarUrl,
    bool AuthorVerified,
    string Description,
    string Trade,
    string City,
    DateTime CreatedAt,
    string[] Photos,
    string? Background);

public record ReactDto([Range(0, 5)] ReactionType Reaction);
public record SharePostDto(string? Description);

public record CreatePostDto
{
    [Required] public string Description { get; init; } = "";
    [Required] public int TradeId { get; init; }
    [Required] public int CityId { get; init; }
    public string[]? PhotoUrls { get; init; }
    public string? Background { get; init; }
}

public record CommentDto(Guid Id, Guid UserId, string UserName, string Body, DateTime CreatedAt)
{
    public string? UserAvatarUrl { get; init; }
    /// <summary>Commentaire auquel cette réponse est rattachée (null = commentaire direct).</summary>
    public Guid? ParentId { get; init; }
}
/// <summary>ReplyToId : commentaire ou réponse auquel on répond (null = commentaire direct).</summary>
public record CreateCommentDto([Required] string Body, Guid? ReplyToId = null);

/// <summary>Hashtag sans « # » : forme de comparaison, forme affichée, nombre de publications visibles.</summary>
public record HashtagDto(string Tag, string Label, int PostsCount);
