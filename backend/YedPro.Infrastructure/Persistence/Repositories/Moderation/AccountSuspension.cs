using Microsoft.AspNetCore.Identity;
using YedPro.Application.Moderation;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

/// <summary>Suspension par verrouillage Identity sans date de fin (chaque appel d'Identity enregistre aussitôt).</summary>
internal sealed class AccountSuspension(UserManager<ApplicationUser> users) : IAccountSuspension
{
    public async Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is not null;

    public async Task<bool> IsAdministratorAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is { } user && await users.IsInRoleAsync(user, Roles.Admin);

    public async Task SuspendAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await users.FindByIdAsync(userId.ToString())
                   ?? throw new InvalidOperationException("Compte à suspendre introuvable.");
        await users.SetLockoutEnabledAsync(user, true);
        await users.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
    }
}
