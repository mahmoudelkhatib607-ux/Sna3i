namespace YedPro.Application.Moderation.Queries;

/// <summary>File d'attente de vérification : artisans non encore vérifiés.</summary>
public sealed record GetPendingArtisansQuery : IQuery<IReadOnlyList<ArtisanCardDto>>;

/// <summary>
/// Artisans non vérifiés ayant déposé des pièces ou confirmé leur téléphone, les plus complets d'abord.
/// </summary>
public sealed record GetVerificationQueueQuery : IQuery<IReadOnlyList<VerificationQueueItemDto>>;

/// <summary>Avis signalés et encore visibles, à modérer.</summary>
public sealed record GetReportedReviewsQuery : IQuery<IReadOnlyList<ReportedReviewDto>>;

/// <summary>Signalements ouverts (publications, commentaires, utilisateurs), avec un aperçu du contenu visé.</summary>
public sealed record GetOpenReportsQuery : IQuery<IReadOnlyList<ReportAdminDto>>;

/// <summary>
/// Comptes, du plus récent au plus ancien. Recherche dans le nom, l'e-mail et le téléphone ; <paramref name="SuspendedOnly"/>
/// pour les comptes suspendus ; <paramref name="Role"/> pour un seul rôle.
/// </summary>
public sealed record GetAdminUsersQuery(string? Text, bool SuspendedOnly, string? Role, int Skip, int Take) : IQuery<AdminUsersPageDto>;

/// <summary>Tableau de bord : statistiques de base.</summary>
public sealed record GetAdminStatsQuery : IQuery<AdminStatsDto>;

/// <summary>Avis signalé vu par l'admin (champ <c>client</c> : nom de l'auteur).</summary>
public sealed record ReportedReviewDto(Guid Id, Guid ArtisanId, string Client, int Rating, string? Comment, DateTime CreatedAt);

/// <summary>Compteurs du tableau de bord (dans cet ordre dans le JSON).</summary>
public sealed record AdminStatsDto(
    int Users,
    int Artisans,
    int Verified,
    int Posts,
    int Conversations,
    int Quotes,
    int AcceptedQuotes,
    int Reviews,
    int OpenReports,
    int PendingVerifications,
    int OpenJobRequests,
    int UpcomingAppointments);
