using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

/// <summary>Présence d'un utilisateur : en ligne, ou date de dernière activité.</summary>
public record PresenceDto(Guid UserId, bool Online, DateTime? LastSeenAt);

/// <summary>Résultat de recherche de personnes (autocomplétion des @mentions).</summary>
public record UserLiteDto(Guid Id, string FullName, string? AvatarUrl, bool IsArtisan);

public record BlockedUserDto(Guid Id, string FullName, string? AvatarUrl, DateTime BlockedAt);

public record CreateReportDto
{
    [Required] public ReportTargetType TargetType { get; init; }
    [Required] public Guid TargetId { get; init; }
    [Required, MaxLength(80)] public string Reason { get; init; } = "";
    [MaxLength(1000)] public string? Details { get; init; }
}

/// <summary>Signalement vu par l'admin, avec un aperçu du contenu visé.</summary>
public record ReportAdminDto(
    Guid Id,
    ReportTargetType TargetType,
    Guid TargetId,
    string Reason,
    string? Details,
    DateTime CreatedAt,
    /// <summary>Null : repéré automatiquement (mot interdit).</summary>
    Guid? ReporterId,
    string? ReporterName,
    /// <summary>Auteur du contenu (ou utilisateur signalé).</summary>
    Guid? TargetUserId,
    string? TargetUserName,
    string? Excerpt,
    /// <summary>Nombre de signalements ouverts sur la même cible.</summary>
    int SameTargetCount);

/// <summary><paramref name="Days"/> : 1, 7 ou 30 ; vide pour une suspension sans fin.</summary>
public record SuspendUserDto(string? Reason, int? Days = null);

/// <summary>Compte vu par l'administrateur, avec la suspension en cours (null si elle date d'avant la tenue de l'historique).</summary>
public record AdminUserDto(
    Guid Id,
    string FullName,
    string? Email,
    string? PhoneNumber,
    string? AvatarUrl,
    string? CityName,
    IReadOnlyList<string> Roles,
    DateTime CreatedAt,
    DateTime? LastSeenAt,
    bool IsSuspended,
    DateTime? SuspendedAt,
    string? SuspensionReason,
    string? SuspendedByName)
{
    /// <summary>Fin d'une suspension limitée.</summary>
    public DateTimeOffset? SuspendedUntil { get; init; }
    /// <summary>Artisan mis en avant jusqu'à cette date.</summary>
    public DateTime? FeaturedUntil { get; init; }
}

/// <summary>Ligne de la liste des comptes : le compte, avec ce qu'il a publié et ce qu'on lui reproche.</summary>
public sealed record AdminUserRowDto : AdminUserDto
{
    public AdminUserRowDto(AdminUserDto user) : base(user) { }

    public string? Governorate { get; init; }
    public IReadOnlyList<string> Trades { get; init; } = [];
    public bool IsVerified { get; init; }
    public double Rating { get; init; }
    public int ReviewsCount { get; init; }
    public int PostsCount { get; init; }
    public int ListingsCount { get; init; }
    /// <summary>Signalements à traiter : le compte lui-même, ses publications, ses commentaires et ses annonces.</summary>
    public int OpenReportsCount { get; init; }
    public int WarningsCount { get; init; }
}

public record AdminUsersPageDto(int Total, IReadOnlyList<AdminUserRowDto> Items);

public record ResolveReportDto
{
    /// <summary>dismiss | delete | suspend</summary>
    [Required] public string Action { get; init; } = "dismiss";
    /// <summary>Suspension : motif (celui du signalement par défaut) et durée en jours (vide : sans fin).</summary>
    public string? Reason { get; init; }
    public int? Days { get; init; }
}
