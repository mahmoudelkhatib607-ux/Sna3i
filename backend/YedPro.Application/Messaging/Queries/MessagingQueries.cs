namespace YedPro.Application.Messaging.Queries;

/// <summary>
/// Mes conversations (client ou artisan), la plus récente d'abord : interlocuteur, aperçu du dernier message,
/// nombre de messages non lus, blocage éventuel.
/// </summary>
public sealed record GetMyConversationsQuery(Guid UserId) : IQuery<IReadOnlyList<ConversationDto>>;

/// <summary>
/// Historique paginé d'une conversation (participants seulement), en ordre chronologique : les <paramref name="Take"/>
/// plus récents (1 à 100), ou ceux d'avant le message <paramref name="Before"/>.
/// </summary>
public sealed record GetConversationMessagesQuery(Guid UserId, Guid ConversationId, Guid? Before, int Take)
    : IQuery<IReadOnlyList<MessageDto>>;

/// <summary>L'utilisateur est-il l'un des deux participants de la conversation ?</summary>
public sealed record IsConversationMemberQuery(Guid UserId, Guid ConversationId) : IQuery<bool>;

/// <summary>
/// Personnes à prévenir quand l'utilisateur passe en ligne / hors ligne : ses interlocuteurs, ses abonnés
/// et les artisans qu'il suit, hors blocages.
/// </summary>
public sealed record GetPresenceAudienceQuery(Guid UserId) : IQuery<IReadOnlyList<Guid>>;

/// <summary>Ce qu'il faut pour lancer un appel : interlocuteur, joignable par push, nom et photo de l'appelant.</summary>
public sealed record CallSetup(Guid CalleeId, bool CalleeHasPush, string CallerName, string? CallerAvatarUrl);

/// <summary>
/// Préparation d'un appel dans une conversation. Refus (403) si l'appelant n'en est pas participant ou si
/// l'un a bloqué l'autre.
/// </summary>
public sealed record GetCallSetupQuery(Guid CallerId, Guid ConversationId) : IQuery<CallSetup>;
