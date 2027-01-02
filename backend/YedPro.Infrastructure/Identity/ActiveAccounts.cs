using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace YedPro.Infrastructure.Identity;

/// <summary>
/// Un jeton reste valable 7 jours : à chaque requête, on vérifie que son compte existe encore et n'est pas suspendu, et on
/// relit son rôle dans l'équipe (un accès retiré cesse aussitôt). Un jeton remis avant un changement de mot de passe est refusé
/// (<see cref="SessionMark"/>). La réponse est gardée 30 s en mémoire ; une suspension, une réactivation, un changement de rôle
/// ou de mot de passe l'efface. Singleton.
/// </summary>
public sealed class ActiveAccounts(IServiceScopeFactory scopes, IMemoryCache cache, TimeProvider clock)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(30);

    /// <summary>État du compte ; <paramref name="StaffRole"/> : Admin, Moderator ou null ; <paramref name="Mark"/> : marque attendue dans ses jetons.</summary>
    public sealed record Account(bool IsActive, string? StaffRole, string? Mark);

    /// <summary>Compte du porteur d'un jeton ; null si le compte est fermé ou si le jeton date d'avant un changement de mot de passe.</summary>
    public async Task<Account?> FindAsync(ClaimsPrincipal user)
    {
        var userId = Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var mark = user.FindFirstValue(SessionMark.ClaimType);
        var account = await GetAsync(userId);
        if (account.IsActive && account.Mark != mark)
        {
            // Mot de passe changé il y a moins de 30 s : la base décide.
            Forget(userId);
            account = await GetAsync(userId);
        }
        return account.IsActive && account.Mark == mark ? account : null;
    }

    private async Task<Account> GetAsync(Guid userId)
    {
        if (cache.TryGetValue(Key(userId), out Account? known)) return known!;

        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var found = await db.Users.AsNoTracking().Where(ApplicationUser.NotSuspendedAt(clock.GetUtcNow()))
            .Where(u => u.Id == userId).Select(u => new { u.PasswordHash }).FirstOrDefaultAsync();
        var active = found is not null;
        // « Admin » passe avant « Moderator » (ordre alphabétique).
        var role = active
            ? await db.UserRoles.Where(ur => ur.UserId == userId).Join(db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.Name)
                .Where(r => r == Roles.Admin || r == Roles.Moderator).OrderBy(r => r).FirstOrDefaultAsync()
            : null;
        var account = new Account(active, role, active ? SessionMark.Of(userId, found!.PasswordHash) : null);
        cache.Set(Key(userId), account, Lifetime);
        return account;
    }

    public void Forget(Guid userId) => cache.Remove(Key(userId));

    private static string Key(Guid userId) => $"active-account:{userId:N}";
}
