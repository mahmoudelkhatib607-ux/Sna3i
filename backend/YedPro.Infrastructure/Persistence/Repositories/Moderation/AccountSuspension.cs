using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

/// <summary>Suspension par verrouillage Identity (sans date de fin, ou jusqu'à <see cref="ApplicationUser.SuspendedUntil"/>) (chaque appel d'Identity enregistre aussitôt).</summary>
internal sealed class AccountSuspension(UserManager<ApplicationUser> users, ActiveAccounts active, LiveConnections connections, TimeProvider clock) : IAccountSuspension
{
    public async Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is not null;

    public async Task<bool> IsAdministratorAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is { } user
        && (await users.IsInRoleAsync(user, Roles.Admin) || await users.IsInRoleAsync(user, Roles.Moderator));

    public async Task<bool> IsSuspendedAsync(Guid userId, CancellationToken ct = default) =>
        await users.FindByIdAsync(userId.ToString()) is { } user && user.IsSuspended(clock.GetUtcNow());

    public async Task SuspendAsync(Guid userId, DateTime? endsAt, CancellationToken ct = default)
    {
        var user = await GetAsync(userId);
        DateTimeOffset? end = endsAt is { } date ? new DateTimeOffset(date, TimeSpan.Zero) : null;
        user.SuspendedUntil = end;
        await users.SetLockoutEnabledAsync(user, true);
        await users.SetLockoutEndDateAsync(user, end ?? DateTimeOffset.MaxValue);
        active.Forget(userId);
        connections.Close(userId);
    }

    public async Task ReactivateAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await GetAsync(userId);
        user.SuspendedUntil = null;
        await users.SetLockoutEndDateAsync(user, null);
        await users.ResetAccessFailedCountAsync(user);
        active.Forget(userId);
    }

    private async Task<ApplicationUser> GetAsync(Guid userId) =>
        await users.FindByIdAsync(userId.ToString()) ?? throw new InvalidOperationException("Compte introuvable.");
}

internal sealed class SuspensionRepository(AppDbContext db, TimeProvider clock) : ISuspensionRepository
{
    public Task<Suspension?> FindActiveAsync(Guid userId, CancellationToken ct = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        return db.Suspensions.OrderByDescending(s => s.SuspendedAt)
            .FirstOrDefaultAsync(s => s.UserId == userId && s.LiftedAt == null && (s.EndsAt == null || s.EndsAt > now), ct);
    }

    public void Add(Suspension suspension) => db.Suspensions.Add(suspension);
}
