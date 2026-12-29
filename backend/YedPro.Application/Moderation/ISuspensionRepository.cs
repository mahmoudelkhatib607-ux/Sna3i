namespace YedPro.Application.Moderation;

/// <summary>Historique des suspensions.</summary>
public interface ISuspensionRepository
{
    /// <summary>Suspension en cours du compte (null pour un compte suspendu avant la tenue de l'historique).</summary>
    Task<Suspension?> FindActiveAsync(Guid userId, CancellationToken ct = default);

    void Add(Suspension suspension);
}
