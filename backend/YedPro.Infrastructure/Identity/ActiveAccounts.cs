using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace YedPro.Infrastructure.Identity;

/// <summary>
/// Un jeton reste valable 7 jours : à chaque requête, on vérifie que son compte existe encore et n'est pas suspendu, et on
/// relit son rôle dans l'équipe (un accès retiré cesse aussitôt). La réponse est gardée 30 s en mémoire ; une suspension,
/// une réactivation ou un changement de rôle l'efface. Singleton.
/// </summary>
public sealed class ActiveAccounts(IServiceScopeFactory scopes, IMemoryCache cache, TimeProvider clock)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(30);

    /// <summary>État du compte ; <paramref name="StaffRole"/> : Admin, Moderator ou null.</summary>
    public sealed record Account(bool IsActive, string? StaffRole);

    public async Task<bool> IsActiveAsync(Guid userId) => (await GetAsync(userId)).IsActive;

    public async Task<Account> GetAsync(Guid userId)
    {
        if (cache.TryGetValue(Key(userId), out Account? known)) return known!;

        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var active = await db.Users.AsNoTracking().Where(ApplicationUser.NotSuspendedAt(clock.GetUtcNow())).AnyAsync(u => u.Id == userId);
        // « Admin » passe avant « Moderator » (ordre alphabétique).
        var role = active
            ? await db.UserRoles.Where(ur => ur.UserId == userId).Join(db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.Name)
                .Where(r => r == Roles.Admin || r == Roles.Moderator).OrderBy(r => r).FirstOrDefaultAsync()
            : null;
        var account = new Account(active, role);
        cache.Set(Key(userId), account, Lifetime);
        return account;
    }

    public void Forget(Guid userId) => cache.Remove(Key(userId));

    private static string Key(Guid userId) => $"active-account:{userId:N}";
}
