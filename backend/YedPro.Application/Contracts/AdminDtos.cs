namespace YedPro.Application.Contracts;

/// <summary>Motif écrit par l'administrateur (avertissement ou retrait d'une annonce).</summary>
public record AdminReasonDto(string? Reason);

/// <summary>Chiffre du tableau de bord : total, ajouts sur la période, et ajouts sur la période d'avant (pour comparer).</summary>
public record AdminKpiDto(int Total, int Added, int Previous);

/// <summary>
/// Chiffres d'un gouvernorat. Artisans, clients et annonces en ligne : aujourd'hui ; demandes et devis acceptés : sur la période.
/// Une demande sans ville, ou un devis, compte dans le gouvernorat du client.
/// </summary>
public record AdminGovernorateDto(string Name, int Artisans, int Clients, int Listings, int JobRequests, int AcceptedQuotes);

/// <summary>Une semaine de la courbe (sept jours à partir de <paramref name="From"/>).</summary>
public record AdminWeekDto(DateTime From, int SignUps, int JobRequests, int Listings, int Quotes);

/// <summary>Demandes de travaux d'un métier, sur la période.</summary>
public record AdminTradeDemandDto(string Trade, int Count);

public record AdminDashboardDto(
    int Days,
    AdminKpiDto Artisans,
    AdminKpiDto Clients,
    AdminKpiDto Listings,
    AdminKpiDto JobRequests,
    AdminKpiDto AcceptedQuotes,
    int OpenReports,
    DateTime? OldestReportAt,
    int PendingVerifications,
    int ReportedListings,
    IReadOnlyList<AdminGovernorateDto> Governorates,
    IReadOnlyList<AdminWeekDto> Weeks,
    IReadOnlyList<AdminTradeDemandDto> Trades);

/// <summary>Annonce vue par l'administrateur (<paramref name="Reports"/> : signalements ouverts).</summary>
public record AdminListingDto(Guid Id, string Title, decimal Price, string Photo, ListingCategory Category, ListingStatus Status,
    string City, string Governorate, Guid SellerId, string SellerName, DateTime CreatedAt, int Reports,
    DateTime? WithdrawnAt, string? WithdrawalReason);

/// <summary><paramref name="Total"/> : annonces qui répondent aux filtres ; les deux autres : toute la marketplace.</summary>
public record AdminListingsPageDto(int Total, int All, int Reported, IReadOnlyList<AdminListingDto> Items);

/// <summary>Ligne de l'historique du back-office.</summary>
public record AdminActionDto(Guid Id, Guid AdminId, string AdminName, AdminActionKind Kind, Guid? UserId, string? UserName,
    string? Subject, string? Reason, DateTime CreatedAt);

public record AdminNameDto(Guid Id, string Name);

/// <summary><paramref name="Admins"/> : ceux qui ont au moins une ligne (filtre de l'écran).</summary>
public record AdminActionsPageDto(int Total, IReadOnlyList<AdminNameDto> Admins, IReadOnlyList<AdminActionDto> Items);

/// <summary>Signalement reçu par un utilisateur : lui-même, une publication, un commentaire ou une annonce.</summary>
public record AdminUserReportDto(Guid Id, ReportTargetType TargetType, Guid TargetId, string Reason, string? Details,
    DateTime CreatedAt, ReportStatus Status, string ReporterName, string? Excerpt);

public record AdminUserPostDto(Guid Id, string Text, string? Photo, DateTime CreatedAt, int Likes, int Comments);

public record AdminUserReviewDto(Guid Id, string Client, int Rating, string? Comment, DateTime CreatedAt, bool IsHidden, bool IsReported);

/// <summary><paramref name="Other"/> : l'autre personne (client du devis si le compte est artisan, sinon l'artisan).</summary>
public record AdminUserQuoteDto(Guid Id, string Title, decimal Total, QuoteStatus Status, DateTime CreatedAt, string Other);

/// <summary>
/// Fiche complète d'un compte. Les listes sont limitées aux plus récents ; les compteurs portent sur tout.
/// Devis : envoyés pour un artisan, reçus pour un client.
/// </summary>
public record AdminUserSheetDto(
    AdminUserDto User,
    bool IsVerified,
    IReadOnlyList<string> Trades,
    double Rating,
    int ReviewsCount,
    int PostsCount,
    int ListingsCount,
    int QuotesCount,
    int AcceptedQuotesCount,
    int JobRequestsCount,
    int OpenReportsCount,
    IReadOnlyList<AdminUserReportDto> Reports,
    IReadOnlyList<AdminUserPostDto> Posts,
    IReadOnlyList<AdminListingDto> Listings,
    IReadOnlyList<AdminUserReviewDto> Reviews,
    IReadOnlyList<AdminUserQuoteDto> Quotes,
    IReadOnlyList<AdminActionDto> Actions);
