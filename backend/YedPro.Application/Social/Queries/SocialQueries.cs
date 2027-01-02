namespace YedPro.Application.Social.Queries;

// Lectures du réseau social (handlers dans Infrastructure/Persistence/Queries/Social).
// ViewerId null = visiteur anonyme (aucun filtre de blocage ni de masquage).

/// <summary>
/// Fil d'actualité, filtrable par métier, ville et hashtag (hors publications masquées). Connecté : parmi les publications
/// récentes, artisans suivis d'abord, puis ma délégation, puis mon gouvernorat, en alternant les auteurs (<see cref="FeedOrder"/>).
/// Visiteur ou hashtag : la plus récente d'abord.
/// </summary>
public sealed record GetFeedQuery(Guid? ViewerId, int? TradeId, int? CityId, string? Governorate, int Page, int Size, string? Hashtag = null) : IQuery<IReadOnlyList<PostDto>>;

/// <summary>Une publication visible (lien permanent).</summary>
public sealed record GetPostQuery(Guid? ViewerId, Guid PostId) : IQuery<PostDto>;

/// <summary>Mes publications enregistrées, les plus récemment enregistrées d'abord.</summary>
public sealed record GetSavedPostsQuery(Guid UserId, int Page, int Size) : IQuery<IReadOnlyList<PostDto>>;

/// <summary>
/// Hashtags dont le début correspond à <paramref name="Search"/> ; sans recherche, les plus utilisés des trois derniers mois.
/// Classés par nombre d'auteurs différents (publier beaucoup seul ne suffit pas à être en tête).
/// </summary>
public sealed record GetHashtagsQuery(Guid? ViewerId, string? Search) : IQuery<IReadOnlyList<HashtagDto>>;

/// <summary>Un hashtag et son nombre de publications visibles (0 s'il n'est pas encore utilisé).</summary>
public sealed record GetHashtagQuery(Guid? ViewerId, string Hashtag) : IQuery<HashtagDto>;

/// <summary>Commentaires et réponses d'une publication, du plus ancien au plus récent (hors auteurs bloqués et réponses à ceux-ci).</summary>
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
