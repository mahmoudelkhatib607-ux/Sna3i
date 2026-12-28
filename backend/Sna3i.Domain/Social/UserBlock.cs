namespace Sna3i.Domain.Social;

/// <summary>Blocage : le bloqué ne peut plus écrire, appeler ni apparaître dans le fil du bloqueur (et inversement).</summary>
public class UserBlock
{
    public Guid BlockerId { get; set; }
    public ApplicationUser Blocker { get; set; } = null!;
    public Guid BlockedId { get; set; }
    public ApplicationUser Blocked { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
