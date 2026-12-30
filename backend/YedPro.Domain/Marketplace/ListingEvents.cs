namespace YedPro.Domain.Marketplace;

/// <summary>
/// Un acheteur a écrit au vendeur : la conversation a reçu la carte de l'annonce suivie de son message
/// (le vendeur est prévenu).
/// </summary>
public sealed record ListingInquired(Guid ListingId, Guid SellerId, Guid BuyerId, Guid ConversationId,
    string Title, DateTime OccurredAt) : IDomainEvent;
