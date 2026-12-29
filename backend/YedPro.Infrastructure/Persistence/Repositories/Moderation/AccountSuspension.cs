using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

/// <summary>Suspension par verrouillage Identity sans date de fin (chaque appel d'Identity enregistre aussitôt).</summary>
internal sealed class AccountSuspension(UserManager<ApplicationUser> users, ActiveAccounts active, TimeProvider clock) : IAccountSuspension
{
    public async Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is not null;

    public async Task<bool> IsAdministratorAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is { } user && await users.IsInRoleAsync(user, Roles.Admin);

    public async Task<bool> IsSuspendedAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is { } user && user.IsSuspended(clock.GetUtcNow());

    public async Task SuspendAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await GetAsync(userId);
        await users.SetLockoutEnabledAsync(user, true);
        await users.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
        active.Forget(userId);
    }

    public async Task ReactivateAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await GetAsync(userId);
        await users.SetLockoutEndDateAsync(user, null);
        await users.ResetAccessFailedCountAsync(user);
        active.Forget(userId);
    }

    private async Task<ApplicationUser> GetAsync(Guid userId) =>
        await users.FindByIdAsync(userId.ToString()) ?? throw new InvalidOperationException("Compte introuvable.");
}

internal sealed class SuspensionRepository(AppDbContext db) : ISuspensionRepository
{
    public Task<Suspension?> FindActiveAsync(Guid userId, CancellationToken ct = default) =>
        db.Suspensions.OrderByDescending(s => s.SuspendedAt).FirstOrDefaultAsync(s => s.UserId == userId && s.LiftedAt == null, ct);

    public void Add(Suspension suspension) => db.Suspensions.Add(suspension);
}
