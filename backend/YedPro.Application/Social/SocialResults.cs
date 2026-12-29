namespace YedPro.Application.Social;

// Réponses des commandes du réseau social (mêmes champs JSON que les objets anonymes renvoyés jusqu'ici).

/// <summary>Publication créée : { id }.</summary>
public sealed record PostCreatedDto(Guid Id);

/// <summary>Partage créé et nouveau compteur de partages de l'original : { id, sharesCount }.</summary>
public sealed record PostShareResultDto(Guid Id, int SharesCount);

/// <summary>Médias ajoutés à une publication : { urls }.</summary>
public sealed record PostPhotosAddedDto(IReadOnlyList<string> Urls);

/// <summary>Réaction enregistrée : compteur et réaction de l'utilisateur (null = aucune).</summary>
public sealed record ReactionOutcome(int LikesCount, ReactionType? MyReaction);

/// <summary>Réponse d'une réaction : { likesCount, liked, myReaction, topReactions }.</summary>
public sealed record ReactionResultDto(int LikesCount, bool Liked, ReactionType? MyReaction, ReactionType[] TopReactions);
