namespace YedPro.Domain.Marketplace;

/// <summary>
/// Un acheteur a écrit au vendeur : la conversation a reçu la carte de l'annonce suivie de son message
/// (le vendeur est prévenu).
/// </summary>
public sealed record ListingInquired(Guid ListingId, Guid SellerId, Guid BuyerId, Guid ConversationId,
    string Title, DateTime OccurredAt) : IDomainEvent;

/// <summary>Une annonce est publiée ou modifiée (ses mots sont contrôlés).</summary>
public sealed record ListingWritten(Guid ListingId, string Title, string? Description, DateTime OccurredAt) : IDomainEvent;

/// <summary>Un administrateur a retiré l'annonce (le vendeur est prévenu, avec le motif).</summary>
public sealed record ListingWithdrawn(Guid ListingId, Guid SellerId, string Title, string Reason, DateTime OccurredAt) : IDomainEvent;

/// <summary>Un administrateur a remis l'annonce en ligne (le vendeur est prévenu).</summary>
public sealed record ListingRestored(Guid ListingId, Guid SellerId, string Title, DateTime OccurredAt) : IDomainEvent;
