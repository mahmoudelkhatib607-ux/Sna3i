namespace YedPro.Application.Moderation;

/// <summary>Suspension des comptes par un administrateur (verrouillage Identity, avec ou sans date de fin).</summary>
public interface IAccountSuspension
{
    Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default);

    /// <summary>Membre de l'équipe : administrateur ou modérateur.</summary>
    Task<bool> IsAdministratorAsync(Guid userId, CancellationToken ct = default);

    Task<bool> IsSuspendedAsync(Guid userId, CancellationToken ct = default);

    /// <summary>Verrouille le compte (enregistré immédiatement par Identity) : connexion refusée, sessions ouvertes fermées.</summary>
    Task SuspendAsync(Guid userId, DateTime? endsAt, CancellationToken ct = default);

    /// <summary>Lève le verrou : le compte peut de nouveau se connecter.</summary>
    Task ReactivateAsync(Guid userId, CancellationToken ct = default);
}
