namespace YedPro.Domain.JobRequests;

/// <summary>Le client a publié une demande de travaux (les artisans du métier sont prévenus).</summary>
public sealed record JobRequestPublished(Guid JobRequestId, Guid ClientId, int TradeId, int? CityId, string Title,
    string Description, bool IsUrgent, DateTime OccurredAt) : IDomainEvent;

/// <summary>
/// Un artisan a répondu à la demande : la conversation avec le client a reçu la carte de la demande
/// suivie de son message (le client est prévenu).
/// </summary>
public sealed record JobRequestAnswered(Guid JobRequestId, Guid ClientId, Guid ArtisanId, Guid ConversationId,
    int TradeId, string Title, DateTime OccurredAt) : IDomainEvent;
