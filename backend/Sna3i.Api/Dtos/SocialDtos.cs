using System.ComponentModel.DataAnnotations;
using Sna3i.Api.Enums;

namespace Sna3i.Api.Dtos;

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

public record ResolveReportDto
{
    /// <summary>dismiss | delete | suspend</summary>
    [Required] public string Action { get; init; } = "dismiss";
}
