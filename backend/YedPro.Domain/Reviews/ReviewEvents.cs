namespace YedPro.Domain.Reviews;

/// <summary>Un client a laissé un avis vérifié : la note de l'artisan est recalculée et l'artisan est notifié.</summary>
public sealed record ReviewSubmitted(Guid ReviewId, Guid ArtisanId, Guid ClientId, int Rating, DateTime OccurredAt) : IDomainEvent;

/// <summary>Un administrateur a masqué l'avis : la note de l'artisan est recalculée sans lui.</summary>
public sealed record ReviewHidden(Guid ReviewId, Guid ArtisanId, DateTime OccurredAt) : IDomainEvent;
