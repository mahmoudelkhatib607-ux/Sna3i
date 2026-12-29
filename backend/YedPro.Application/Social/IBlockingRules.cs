namespace YedPro.Application.Social;

/// <summary>Blocages entre utilisateurs : deux personnes dont l'une a bloqué l'autre ne peuvent plus échanger.</summary>
public interface IBlockingRules
{
    Task<bool> IsBlockedEitherWayAsync(Guid a, Guid b, CancellationToken ct = default);
}
