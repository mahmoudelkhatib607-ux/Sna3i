namespace YedPro.Application.Moderation.Queries;

/// <summary>Tableau de bord sur 7, 30 ou 365 jours (30 pour toute autre valeur) : chiffres, carte, courbe et métiers.</summary>
public sealed record GetAdminDashboardQuery(int Days) : IQuery<AdminDashboardDto>;

/// <summary>État d'une annonce dans le filtre de l'administrateur.</summary>
public enum AdminListingState { All, Online, Reserved, Sold, Reported, Withdrawn }

/// <summary>
/// Toutes les annonces, signalées d'abord puis les plus récentes. Recherche dans le titre et le nom du vendeur, sans tenir
/// compte des accents.
/// </summary>
public sealed record GetAdminListingsQuery(string? Text, int? CategoryId, AdminListingState State, string? Governorate,
    int Skip, int Take) : IQuery<AdminListingsPageDto>;

/// <summary>Fiche complète d'un compte : ce qu'il publie, ce qu'on lui reproche et ce que l'administration a déjà fait.</summary>
public sealed record GetAdminUserSheetQuery(Guid UserId) : IQuery<AdminUserSheetDto>;

/// <summary>Familles d'actions du filtre de l'historique. Settings : messages, métiers, équipe, mots, mises en avant, exports.</summary>
public enum AdminActionGroup { All, Suspensions, Warnings, Verifications, Contents, Reports, Settings }

/// <summary>Historique du back-office, du plus récent au plus ancien.</summary>
public sealed record GetAdminActionsQuery(string? Text, Guid? AdminId, AdminActionGroup Group, int Skip, int Take)
    : IQuery<AdminActionsPageDto>;
