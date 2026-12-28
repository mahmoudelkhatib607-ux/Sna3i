using Sna3i.Api.Enums;

namespace Sna3i.Api.Models;

/// <summary>Publication masquée par un utilisateur (« Masquer la publication »).</summary>
public class HiddenPost
{
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public Guid PostId { get; set; }
    public Post Post { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Publication enregistrée (« Enregistrements »).</summary>
public class SavedPost
{
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public Guid PostId { get; set; }
    public Post Post { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Blocage : le bloqué ne peut plus écrire, appeler ni apparaître dans le fil du bloqueur (et inversement).</summary>
public class UserBlock
{
    public Guid BlockerId { get; set; }
    public ApplicationUser Blocker { get; set; } = null!;
    public Guid BlockedId { get; set; }
    public ApplicationUser Blocked { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Signalement d'une publication, d'un commentaire ou d'un utilisateur (modéré par l'admin).</summary>
public class Report
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ReporterId { get; set; }
    public ApplicationUser Reporter { get; set; } = null!;
    public ReportTargetType TargetType { get; set; }
    public Guid TargetId { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string? Details { get; set; }
    public ReportStatus Status { get; set; } = ReportStatus.Open;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAt { get; set; }
}
