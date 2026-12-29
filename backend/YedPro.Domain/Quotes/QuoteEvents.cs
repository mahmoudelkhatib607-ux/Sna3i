namespace YedPro.Domain.Quotes;

/// <summary>Un artisan a envoyé un devis au client de la conversation.</summary>
public sealed record QuoteCreated(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId, DateTime OccurredAt) : IDomainEvent;

/// <summary>L'artisan a modifié un devis sans réponse (nouvelle version).</summary>
public sealed record QuoteRevised(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId, DateTime OccurredAt) : IDomainEvent;

/// <summary>L'artisan a retiré un devis sans réponse.</summary>
public sealed record QuoteCancelled(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId,
    string Title, DateTime OccurredAt) : IDomainEvent;

/// <summary>Le client a accepté le devis (la demande de travaux liée est attribuée à l'artisan).</summary>
public sealed record QuoteAccepted(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId,
    string Title, Guid? JobRequestId, DateTime OccurredAt) : IDomainEvent;

/// <summary>Le client a refusé le devis.</summary>
public sealed record QuoteRejected(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId,
    string Title, DateTime OccurredAt) : IDomainEvent;

/// <summary>L'artisan a commencé les travaux.</summary>
public sealed record QuoteWorkStarted(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId,
    string Title, DateTime OccurredAt) : IDomainEvent;

/// <summary>L'artisan a terminé les travaux : le client peut laisser un avis vérifié.</summary>
public sealed record QuoteCompleted(Guid QuoteId, Guid ConversationId, Guid ArtisanId, Guid ClientId,
    string Title, Guid? JobRequestId, DateTime OccurredAt) : IDomainEvent;
