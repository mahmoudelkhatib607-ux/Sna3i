using Microsoft.AspNetCore.Identity;

namespace Sna3i.Domain.Users;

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

    // Relation 1-1 optionnelle : rempli uniquement si l'utilisateur est artisan.
    public ArtisanProfile? ArtisanProfile { get; set; }
}
