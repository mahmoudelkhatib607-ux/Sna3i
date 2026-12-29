
namespace YedPro.Domain.Artisans;

/// <summary>
/// Profil professionnel d'un artisan (CDC §4.2). Clé primaire partagée avec l'utilisateur.
/// L'artisan modifie son profil par <see cref="UpdateDetails"/> ; la note moyenne et le nombre d'avis,
/// mis en cache, changent par <see cref="ApplyRating"/> ; le badge « vérifié » par <see cref="Verify"/>.
/// Plusieurs setters restent publics : le jeu de démonstration (DemoSeeder) crée les profils complets.
/// </summary>
public class ArtisanProfile : IHasDomainEvents
{
    private readonly List<IDomainEvent> _domainEvents = new();

    /// <summary>Profil d'un compte qui vient de s'inscrire comme artisan, avec ses métiers.</summary>
    public static ArtisanProfile OpenFor(Guid userId, IEnumerable<int>? tradeIds)
    {
        var profile = new ArtisanProfile { UserId = userId };
        profile.ReplaceTrades(tradeIds ?? []);
        return profile;
    }

    public Guid UserId { get; set; }              // PK = FK vers ApplicationUser
    public ApplicationUser User { get; private set; } = null!;

    public string? Bio { get; set; }
    public int YearsExperience { get; set; }
    public Availability Availability { get; set; } = Availability.Available;
    /// <summary>Accepte les interventions en urgence (filtre « Urgence »).</summary>
    public bool AcceptsUrgent { get; private set; }

    // Badge "vérifié" attribué par un admin après contrôle identité/métier.
    public bool IsVerified { get; set; }
    public DateTime? VerifiedAt { get; set; }

    // Note moyenne mise en cache (recalculée à chaque nouvel avis).
    public double AverageRating { get; set; }
    public int ReviewsCount { get; set; }

    public ICollection<ArtisanTrade> ArtisanTrades { get; private set; } = new List<ArtisanTrade>();
    public ICollection<Review> Reviews { get; private set; } = new List<Review>();

    /// <summary>
    /// L'artisan met à jour son profil : présentation, expérience et disponibilité toujours ;
    /// urgence, ville (portée par son compte) et métiers seulement s'ils sont fournis.
    /// </summary>
    public void UpdateDetails(string? bio, int yearsExperience, Availability availability,
        bool? acceptsUrgent, int? cityId, IEnumerable<int>? tradeIds)
    {
        Bio = bio;
        YearsExperience = yearsExperience;
        Availability = availability;
        if (acceptsUrgent is not null) AcceptsUrgent = acceptsUrgent.Value;
        if (cityId is not null) Account.MoveTo(cityId.Value);
        if (tradeIds is not null) ReplaceTrades(tradeIds);
    }

    /// <summary>Remplace les métiers de l'artisan (sans doublon, dans l'ordre donné).</summary>
    public void ReplaceTrades(IEnumerable<int> tradeIds)
    {
        ArtisanTrades.Clear();
        foreach (var tradeId in tradeIds.Distinct())
            ArtisanTrades.Add(new ArtisanTrade { ArtisanProfileUserId = UserId, TradeId = tradeId });
    }

    /// <summary>Met à jour la note moyenne et le nombre d'avis affichés (avis visibles uniquement).</summary>
    public void ApplyRating(RatingSummary rating)
    {
        AverageRating = rating.Average;
        ReviewsCount = rating.Count;
    }

    /// <summary>Un administrateur attribue le badge « vérifié » après contrôle des pièces.</summary>
    public void Verify(DateTime nowUtc)
    {
        IsVerified = true;
        VerifiedAt = nowUtc;
        _domainEvents.Add(new ArtisanVerified(UserId, nowUtc));
    }

    /// <summary>Un administrateur refuse la vérification (pièces illisibles…) : le badge n'est pas attribué.</summary>
    public void RejectVerification(VerificationRejectionNote note, DateTime nowUtc) =>
        _domainEvents.Add(new ArtisanVerificationRejected(UserId, note, nowUtc));

    public IReadOnlyCollection<IDomainEvent> GetDomainEvents() => _domainEvents.AsReadOnly();

    public void ClearDomainEvents() => _domainEvents.Clear();

    /// <summary>Compte de l'artisan : doit être chargé avec le profil pour changer la ville.</summary>
    private ApplicationUser Account => User ?? throw new InvalidOperationException(
        "Le compte de l'artisan doit être chargé avec son profil pour changer sa ville.");
}
