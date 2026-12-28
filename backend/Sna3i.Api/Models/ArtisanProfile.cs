using Sna3i.Api.Enums;

namespace Sna3i.Api.Models;

/// <summary>
/// Profil professionnel d'un artisan (CDC §4.2). Clé primaire partagée avec l'utilisateur.
/// </summary>
public class ArtisanProfile
{
    public Guid UserId { get; set; }              // PK = FK vers ApplicationUser
    public ApplicationUser User { get; set; } = null!;

    public string? Bio { get; set; }
    public int YearsExperience { get; set; }
    public Availability Availability { get; set; } = Availability.Available;
    /// <summary>Accepte les interventions en urgence (filtre « Urgence »).</summary>
    public bool AcceptsUrgent { get; set; }

    // Badge "vérifié" attribué par un admin après contrôle identité/métier.
    public bool IsVerified { get; set; }
    public DateTime? VerifiedAt { get; set; }

    // Note moyenne mise en cache (recalculée à chaque nouvel avis).
    public double AverageRating { get; set; }
    public int ReviewsCount { get; set; }

    public ICollection<ArtisanTrade> ArtisanTrades { get; set; } = new List<ArtisanTrade>();
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
}
