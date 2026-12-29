using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries;

/// <summary>
/// Règles transverses côté données : blocages entre utilisateurs et @mentions.
/// L'analyse des mentions est une règle du domaine (<see cref="Mentions"/>) ; ces membres restent pour les autres contextes.
/// </summary>
public static class SocialRules
{
    /// <summary>Utilisateurs que je ne dois pas voir : ceux que j'ai bloqués et ceux qui m'ont bloqué.</summary>
    public static IQueryable<Guid> BlockedWith(AppDbContext db, Guid me) =>
        db.UserBlocks.Where(b => b.BlockerId == me).Select(b => b.BlockedId)
            .Union(db.UserBlocks.Where(b => b.BlockedId == me).Select(b => b.BlockerId));

    /// <summary>Comptes suspendus : leurs profils et leurs publications ne sont plus montrés.</summary>
    public static IQueryable<Guid> Suspended(AppDbContext db)
    {
        var limit = ApplicationUser.SuspensionThreshold(DateTimeOffset.UtcNow);
        return db.Users.Where(u => u.LockoutEnd >= limit).Select(u => u.Id);
    }

    public static Task<bool> IsBlockedEitherWayAsync(AppDbContext db, Guid a, Guid b) =>
        db.UserBlocks.AnyAsync(x => (x.BlockerId == a && x.BlockedId == b) || (x.BlockerId == b && x.BlockedId == a));

    /// <summary>Texte lisible (mentions remplacées par « @Nom ») pour les notifications.</summary>
    public static string Plain(string? text) => Mentions.ToPlainText(text);

    /// <summary>
    /// Parmi <paramref name="ids"/>, les comptes existants sans blocage avec l'auteur (dans un sens ou dans l'autre),
    /// dans l'ordre de la base.
    /// </summary>
    public static async Task<List<Guid>> MentionableAsync(AppDbContext db, Guid authorId, List<Guid> ids,
        CancellationToken ct = default)
    {
        var blocked = await BlockedWith(db, authorId).ToListAsync(ct);
        return await db.Users.Where(u => ids.Contains(u.Id) && !blocked.Contains(u.Id)).Select(u => u.Id).ToListAsync(ct);
    }
}
