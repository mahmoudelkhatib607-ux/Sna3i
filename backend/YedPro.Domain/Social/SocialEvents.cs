namespace YedPro.Domain.Social;

/// <summary>Un artisan a publié une réalisation (les personnes @mentionnées sont prévenues).</summary>
public sealed record PostPublished(Guid PostId, Guid AuthorId, string Description, DateTime OccurredAt) : IDomainEvent;

/// <summary>
/// Un artisan a partagé une publication sur son fil (<paramref name="ShareId"/> = le partage créé,
/// <paramref name="OriginalPostId"/> = la publication d'origine, jamais un partage).
/// </summary>
public sealed record PostShared(Guid ShareId, Guid OriginalPostId, Guid OriginalAuthorId, Guid SharerId,
    string Text, DateTime OccurredAt) : IDomainEvent;

/// <summary>Première réaction d'un utilisateur sur une publication (un changement de réaction n'en est pas une).</summary>
public sealed record PostReacted(Guid PostId, Guid PostAuthorId, Guid UserId, ReactionType Reaction,
    DateTime OccurredAt) : IDomainEvent;

/// <summary>
/// Un utilisateur a commenté une publication, ou répondu à un commentaire
/// (<paramref name="RepliedToUserId"/> = son auteur, null pour un commentaire direct).
/// </summary>
public sealed record PostCommented(Guid PostId, Guid CommentId, Guid PostAuthorId, Guid CommenterId,
    string Body, Guid? RepliedToUserId, DateTime OccurredAt) : IDomainEvent;

/// <summary>Une story a été publiée.</summary>
public sealed record StoryPublished(Guid StoryId, string? Caption, DateTime OccurredAt) : IDomainEvent;

/// <summary>Un utilisateur s'est abonné à un artisan.</summary>
public sealed record ArtisanFollowed(Guid FollowerId, Guid ArtisanId, DateTime OccurredAt) : IDomainEvent;
