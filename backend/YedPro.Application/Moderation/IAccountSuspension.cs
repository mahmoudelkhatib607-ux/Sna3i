namespace YedPro.Application.Moderation;

/// <summary>Suspension des comptes par un administrateur (verrouillage Identity sans date de fin).</summary>
public interface IAccountSuspension
{
    Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default);

    Task<bool> IsAdministratorAsync(Guid userId, CancellationToken ct = default);

    /// <summary>Verrouille le compte (enregistré immédiatement par Identity) : il ne peut plus se connecter.</summary>
    Task SuspendAsync(Guid userId, CancellationToken ct = default);
}
