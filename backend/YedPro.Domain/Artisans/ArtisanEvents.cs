namespace YedPro.Domain.Artisans;

/// <summary>Un administrateur a attribué le badge « vérifié » : les pièces en attente sont validées, l'artisan est notifié.</summary>
public sealed record ArtisanVerified(Guid ArtisanId, DateTime OccurredAt) : IDomainEvent;

/// <summary>Un administrateur a refusé la vérification : les pièces en attente sont refusées, le motif est notifié.</summary>
public sealed record ArtisanVerificationRejected(Guid ArtisanId, VerificationRejectionNote Note, DateTime OccurredAt) : IDomainEvent;
