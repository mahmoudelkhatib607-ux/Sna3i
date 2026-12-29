namespace YedPro.Domain.Social;

/// <summary>
/// Blocage : le bloqué ne peut plus écrire, appeler ni apparaître dans le fil du bloqueur (et inversement).
/// </summary>
public sealed class UserBlock
{
    private UserBlock() { } // EF Core

    public Guid BlockerId { get; private set; }
    public ApplicationUser Blocker { get; private set; } = null!;
    public Guid BlockedId { get; private set; }
    public ApplicationUser Blocked { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }

    /// <summary>Nouveau blocage (on ne se bloque pas soi-même : vérifié par le cas d'utilisation, avec son message).</summary>
    public static UserBlock Create(Guid blockerId, Guid blockedId, DateTime nowUtc)
    {
        if (blockerId == blockedId) throw new DomainException("Un utilisateur ne peut pas se bloquer lui-même.");
        return new UserBlock { BlockerId = blockerId, BlockedId = blockedId, CreatedAt = nowUtc };
    }
}
