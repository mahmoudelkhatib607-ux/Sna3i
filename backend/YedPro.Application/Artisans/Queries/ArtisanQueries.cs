namespace YedPro.Application.Artisans.Queries;

/// <summary>
/// Recherche filtrée d'artisans (métier, délégation ou gouvernorat, dispo, urgence, texte, mieux notés), sans les utilisateurs
/// bloqués dans un sens ou dans l'autre. Avec <paramref name="Lat"/>/<paramref name="Lng"/> : distance depuis
/// cette position (à l'échelle de la ville), rayon facultatif, du plus proche au plus loin.
/// <paramref name="Skip"/>/<paramref name="Take"/> pour paginer (Take = 0 : tout, 500 au plus).
/// </summary>
public sealed record SearchArtisansQuery(
    Guid? ViewerId,
    int? TradeId,
    int? CityId,
    string? Governorate,
    Availability? Availability,
    bool TopRated,
    string? Text,
    bool Urgent,
    double? Lat,
    double? Lng,
    double? RadiusKm,
    int Skip,
    int Take) : IQuery<IReadOnlyList<ArtisanCardDto>>;

/// <summary>
/// Profil public d'un artisan : portfolio, avis visibles, réalisations, abonnement, réactivité, droit de laisser
/// un avis. Introuvable pour les personnes que l'artisan a bloquées.
/// </summary>
public sealed record GetArtisanDetailQuery(Guid? ViewerId, Guid ArtisanId) : IQuery<ArtisanDetailDto>;

/// <summary>Tableau de bord de l'artisan sur 7, 30 ou 90 jours (et la période précédente).</summary>
public sealed record GetArtisanDashboardQuery(Guid ArtisanId, int Days) : IQuery<DashboardDto>;

/// <summary>Le compte existe-t-il encore ? (vérifié avant d'enregistrer une photo de profil, pour ne pas laisser de fichier orphelin)</summary>
public sealed record EnsureAccountExistsQuery(Guid UserId) : IQuery<Unit>;
