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
    Guid ReporterId,
    string ReporterName,
    /// <summary>Auteur du contenu (ou utilisateur signalé).</summary>
    Guid? TargetUserId,
    string? TargetUserName,
    string? Excerpt,
    /// <summary>Nombre de signalements ouverts sur la même cible.</summary>
    int SameTargetCount);

public record SuspendUserDto(string? Reason);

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
    string? SuspendedByName);

public record AdminUsersPageDto(int Total, IReadOnlyList<AdminUserDto> Items);

public record ResolveReportDto
{
    /// <summary>dismiss | delete | suspend</summary>
    [Required] public string Action { get; init; } = "dismiss";
}
