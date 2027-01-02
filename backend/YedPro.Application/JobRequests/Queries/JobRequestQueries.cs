namespace YedPro.Application.JobRequests.Queries;

/// <summary>Mes demandes (ouvertes d'abord, puis les plus récentes), avec les artisans qui ont répondu.</summary>
public sealed record GetMyJobRequestsQuery(Guid ClientId) : IQuery<IReadOnlyList<JobRequestDto>>;

/// <summary>
/// Demandes ouvertes pour l'artisan : ses métiers par défaut (<paramref name="TradeId"/> pour un métier précis),
/// ville facultative, urgentes seulement si demandé ; urgentes d'abord.
/// </summary>
public sealed record GetOpenJobRequestsQuery(Guid ArtisanId, int? TradeId, int? CityId, string? Governorate, bool UrgentOnly)
    : IQuery<IReadOnlyList<JobRequestDto>>;

/// <summary>
/// Demandes à montrer dans le fil de l'artisan : ouvertes, de ses métiers, de son gouvernorat (ou sans ville), auxquelles il
/// n'a pas répondu ; urgentes d'abord, puis les plus récentes (10 au plus). Sans ville sur son profil : toute la Tunisie.
/// </summary>
public sealed record GetNearbyJobRequestsQuery(Guid ArtisanId) : IQuery<IReadOnlyList<JobRequestDto>>;

/// <summary>
/// Détail d'une demande : visible de son auteur, des artisans qui y ont répondu et, tant qu'elle est ouverte,
/// des artisans (<paramref name="IsArtisan"/>) ; jamais à travers un blocage.
/// </summary>
public sealed record GetJobRequestQuery(Guid UserId, Guid JobRequestId, bool IsArtisan) : IQuery<JobRequestDto>;
