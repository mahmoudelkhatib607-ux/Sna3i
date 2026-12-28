using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Enums;

namespace Sna3i.Api.Services;

/// <summary>Règles transverses : blocages entre utilisateurs et @mentions.</summary>
public static partial class SocialRules
{
    /// <summary>Utilisateurs que je ne dois pas voir : ceux que j'ai bloqués et ceux qui m'ont bloqué.</summary>
    public static IQueryable<Guid> BlockedWith(AppDbContext db, Guid me) =>
        db.UserBlocks.Where(b => b.BlockerId == me).Select(b => b.BlockedId)
            .Union(db.UserBlocks.Where(b => b.BlockedId == me).Select(b => b.BlockerId));

    public static Task<bool> IsBlockedEitherWayAsync(AppDbContext db, Guid a, Guid b) =>
        db.UserBlocks.AnyAsync(x => (x.BlockerId == a && x.BlockedId == b) || (x.BlockerId == b && x.BlockedId == a));

    /// <summary>Jeton de mention inséré par le front : @[Nom Prénom](guid).</summary>
    [GeneratedRegex(@"@\[([^\]\[]{1,80})\]\(([0-9a-fA-F-]{36})\)")]
    private static partial Regex MentionRegex();

    public static IEnumerable<Guid> ParseMentions(string? text) =>
        string.IsNullOrEmpty(text)
            ? Enumerable.Empty<Guid>()
            : MentionRegex().Matches(text).Select(m => Guid.TryParse(m.Groups[2].Value, out var g) ? g : Guid.Empty)
                .Where(g => g != Guid.Empty).Distinct();

    /// <summary>Texte lisible (mentions remplacées par « @Nom ») pour les notifications.</summary>
    public static string Plain(string? text) =>
        string.IsNullOrEmpty(text) ? "" : MentionRegex().Replace(text, m => "@" + m.Groups[1].Value);

    /// <summary>Notifie les personnes mentionnées (existantes, hors auteur et hors blocages).</summary>
    public static async Task NotifyMentionsAsync(AppDbContext db, NotificationService notify,
        Guid authorId, string authorName, string? text, LocText where, string link)
    {
        var ids = ParseMentions(text).Where(id => id != authorId).Take(10).ToList();
        if (ids.Count == 0) return;
        var blocked = await BlockedWith(db, authorId).ToListAsync();
        var existing = await db.Users.Where(u => ids.Contains(u.Id) && !blocked.Contains(u.Id)).Select(u => u.Id).ToListAsync();
        var excerpt = Plain(text);
        if (excerpt.Length > 90) excerpt = excerpt[..90] + "…";
        foreach (var id in existing)
            await notify.PushAsync(id, NotificationType.Mention, Loc.T("{0} vous a mentionné {1}", authorName, where), excerpt, link);
    }
}
