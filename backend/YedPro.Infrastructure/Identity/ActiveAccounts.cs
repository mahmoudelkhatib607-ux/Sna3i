using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace YedPro.Infrastructure.Identity;

/// <summary>
/// Un jeton reste valable 7 jours : à chaque requête, on vérifie que son compte existe encore et n'est pas suspendu.
/// La réponse est gardée 30 s en mémoire ; une suspension ou une réactivation l'efface aussitôt. Singleton.
/// </summary>
public sealed class ActiveAccounts(IServiceScopeFactory scopes, IMemoryCache cache, TimeProvider clock)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(30);

    public async Task<bool> IsActiveAsync(Guid userId)
    {
        if (cache.TryGetValue(Key(userId), out bool known)) return known;

        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var limit = ApplicationUser.SuspensionThreshold(clock.GetUtcNow());
        var active = await db.Users.AsNoTracking().AnyAsync(u => u.Id == userId && (u.LockoutEnd == null || u.LockoutEnd < limit));
        cache.Set(Key(userId), active, Lifetime);
        return active;
    }

    public void Forget(Guid userId) => cache.Remove(Key(userId));

    private static string Key(Guid userId) => $"active-account:{userId:N}";
}
