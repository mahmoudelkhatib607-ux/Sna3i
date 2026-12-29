namespace YedPro.Application.Social.Queries;

// Lectures du réseau social (handlers dans Infrastructure/Persistence/Queries/Social).
// ViewerId null = visiteur anonyme (aucun filtre de blocage ni de masquage).

/// <summary>Fil d'actualité, du plus récent au plus ancien, filtrable par métier et ville (hors publications masquées).</summary>
public sealed record GetFeedQuery(Guid? ViewerId, int? TradeId, int? CityId, string? Governorate, int Page, int Size) : IQuery<IReadOnlyList<PostDto>>;

/// <summary>Une publication visible (lien permanent).</summary>
public sealed record GetPostQuery(Guid? ViewerId, Guid PostId) : IQuery<PostDto>;

/// <summary>Mes publications enregistrées, les plus récemment enregistrées d'abord.</summary>
public sealed record GetSavedPostsQuery(Guid UserId, int Page, int Size) : IQuery<IReadOnlyList<PostDto>>;

/// <summary>Commentaires d'une publication, du plus ancien au plus récent (hors auteurs bloqués).</summary>
public sealed record GetPostCommentsQuery(Guid? ViewerId, Guid PostId) : IQuery<IReadOnlyList<CommentDto>>;

/// <summary>Les 3 réactions les plus fréquentes d'une publication.</summary>
public sealed record GetPostTopReactionsQuery(Guid PostId) : IQuery<ReactionType[]>;

/// <summary>
/// La publication existe et l'utilisateur en est l'auteur (404, sinon 403) : vérifié avant d'enregistrer
/// des fichiers à lui ajouter.
/// </summary>
public sealed record CheckPostAuthorQuery(Guid UserId, Guid PostId) : IQuery<Unit>;

/// <summary>Stories non expirées, les plus récentes d'abord (hors auteurs bloqués).</summary>
public sealed record GetActiveStoriesQuery(Guid? ViewerId) : IQuery<IReadOnlyList<StoryDto>>;

/// <summary>Artisans à suivre : non suivis, hors moi, vérifiés et mieux notés d'abord (10 au plus).</summary>
public sealed record GetArtisanSuggestionsQuery(Guid UserId) : IQuery<IReadOnlyList<ArtisanCardDto>>;

/// <summary>Les artisans que je suis (= mes contacts), les plus récents d'abord.</summary>
public sealed record GetFollowedArtisansQuery(Guid UserId) : IQuery<IReadOnlyList<FollowDto>>;
