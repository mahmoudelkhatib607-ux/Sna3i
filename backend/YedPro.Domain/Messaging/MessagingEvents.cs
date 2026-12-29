namespace YedPro.Domain.Messaging;

/// <summary>Un participant a écrit dans la conversation (diffusé en direct, destinataire notifié).</summary>
public sealed record MessageSent(Guid MessageId, Guid ConversationId, Guid SenderId, Guid RecipientId,
    MessageContent Content, DateTime OccurredAt) : IDomainEvent;

/// <summary>Un participant a lu les messages reçus : l'autre voit « Vu » (diffusé en direct).</summary>
public sealed record ConversationRead(Guid ConversationId, Guid ReaderId, DateTime OccurredAt) : IDomainEvent;

/// <summary>
/// Un appel s'est terminé et a été tracé dans la conversation. Appel manqué : l'appelé est notifié,
/// sauf s'il a lui-même refusé (<paramref name="NotifyMissed"/> faux).
/// </summary>
public sealed record CallLogged(Guid MessageId, Guid ConversationId, Guid CallerId, Guid CalleeId,
    CallLog Call, bool NotifyMissed, DateTime OccurredAt) : IDomainEvent;
