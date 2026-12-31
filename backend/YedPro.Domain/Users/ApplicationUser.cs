using System.Linq.Expressions;
using Microsoft.AspNetCore.Identity;

namespace YedPro.Domain.Users;

/// <summary>
/// Utilisateur de la plateforme. Hérite d'IdentityUser (Guid) : mot de passe haché,
/// email/téléphone, verrouillage, etc. sont gérés par ASP.NET Identity.
/// Un même compte peut être Artisan ET Client (via les rôles Identity).
/// </summary>
public class ApplicationUser : IdentityUser<Guid>
{
    public string FullName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public int? CityId { get; set; }
    public City? City { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>Dernière activité (déconnexion du temps réel) — « Actif il y a 5 min ».</summary>
    public DateTime? LastSeenAt { get; set; }
    /// <summary>
    /// Langue de l'interface : "fr", "ar" (arabe) ou "aeb" (derja tunisienne). Sert aux textes produits
    /// par le serveur pour cet utilisateur (notifications, notifications push quand l'appli est fermée).
    /// </summary>
    public string Language { get; set; } = "fr";

    /// <summary>Fin d'une suspension limitée dans le temps ; null sinon (une suspension sans fin est un verrou sans date).</summary>
    public DateTimeOffset? SuspendedUntil { get; set; }

    // Relation 1-1 optionnelle : rempli uniquement si l'utilisateur est artisan.
    public ArtisanProfile? ArtisanProfile { get; set; }

    /// <summary>Nouveau compte (le mot de passe et les rôles sont ajoutés par Identity).</summary>
    public static ApplicationUser Register(string email, string? phone, string fullName, int? cityId, DateTime nowUtc) => new()
    {
        UserName = email,
        Email = email,
        PhoneNumber = phone,
        FullName = fullName,
        CityId = cityId,
        CreatedAt = nowUtc
    };

    public void ChangeAvatar(string avatarUrl) => AvatarUrl = avatarUrl;

    public void MoveTo(int cityId) => CityId = cityId;

    /// <summary>
    /// Pourquoi le compte ne peut pas se connecter : suspendu par un administrateur (verrou sans date de fin),
    /// ou trop d'essais de mot de passe (verrou de quelques minutes).
    /// </summary>
    public Error LockoutError(DateTimeOffset now)
    {
        var end = LockoutEnd ?? DateTimeOffset.MaxValue;
        if (IsSuspension(end, now)) return AccountErrors.Suspended;
        if (SuspendedUntil is { } until && until > now) return AccountErrors.SuspendedUntil(until);
        return AccountErrors.TooManyAttempts(Math.Max(1, (int)Math.Ceiling((end - now).TotalMinutes)));
    }

    /// <summary>Verrou dû aux essais de mot de passe : levé quand le mot de passe est réinitialisé (pas une suspension).</summary>
    public bool HasTemporaryLockout(DateTimeOffset now) => LockoutEnd is not null && !IsSuspended(now);

    /// <summary>Suspendu par un administrateur (et pas seulement verrouillé après des essais ratés).</summary>
    public bool IsSuspended(DateTimeOffset now) => SuspendedUntil > now || (LockoutEnd is { } end && IsSuspension(end, now));

    /// <summary>La même règle, pour les requêtes en base.</summary>
    public static Expression<Func<ApplicationUser, bool>> SuspendedAt(DateTimeOffset now)
    {
        var limit = SuspensionThreshold(now);
        return u => u.LockoutEnd >= limit || u.SuspendedUntil > now;
    }

    /// <summary>Le contraire de <see cref="SuspendedAt"/>.</summary>
    public static Expression<Func<ApplicationUser, bool>> NotSuspendedAt(DateTimeOffset now)
    {
        var limit = SuspensionThreshold(now);
        return u => (u.LockoutEnd == null || u.LockoutEnd < limit) && (u.SuspendedUntil == null || u.SuspendedUntil <= now);
    }

    /// <summary>Un verrou qui finit après cette date est une suspension.</summary>
    public static DateTimeOffset SuspensionThreshold(DateTimeOffset now) => now.AddYears(1);

    private static bool IsSuspension(DateTimeOffset end, DateTimeOffset now) => end >= SuspensionThreshold(now);
}
