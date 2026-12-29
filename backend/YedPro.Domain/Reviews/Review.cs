namespace YedPro.Domain.Reviews;

/// <summary>
/// Avis + note (1–5 étoiles) laissé par un client sur un artisan (CDC §4.8) : racine de l'agrégat.
/// Un avis se dépose par <see cref="Submit"/> (avis vérifié : il suit un devis accepté), se signale
/// par <see cref="Report"/> et se masque par <see cref="Hide"/>.
/// Plusieurs setters restent publics : le jeu de démonstration (DemoSeeder) crée des avis complets.
/// </summary>
public class Review : AggregateRoot<Guid>
{
    public const int MinRating = 1;
    public const int MaxRating = 5;

    public Review() => Id = Guid.NewGuid();

    public Guid ArtisanId { get; set; }                 // artisan noté
    public ArtisanProfile Artisan { get; private set; } = null!;

    public Guid ClientId { get; set; }                  // auteur de l'avis
    public ApplicationUser Client { get; private set; } = null!;

    public int Rating { get; set; }                     // 1..5
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public bool IsReported { get; private set; }        // signalé comme abusif
    public bool IsHidden { get; private set; }          // masqué par l'admin
    /// <summary>Avis vérifié : laissé après un devis accepté avec cet artisan.</summary>
    public bool IsVerified { get; set; }
    public Guid? QuoteId { get; private set; }

    /// <summary>
    /// Un client laisse un avis vérifié sur un artisan. Règles, dans l'ordre : on ne se note pas soi-même,
    /// l'artisan doit exister, un seul avis par client et par artisan, un devis accepté (ou des travaux
    /// en cours ou terminés) avec cet artisan est nécessaire, la note va de 1 à 5.
    /// </summary>
    public static Result<Review> Submit(Guid artisanId, Guid clientId, int rating, string? comment,
        ReviewEligibility eligibility, DateTime nowUtc)
    {
        if (clientId == artisanId) return ReviewErrors.SelfReview;
        if (!eligibility.ArtisanExists) return ReviewErrors.ArtisanNotFound;
        if (eligibility.AlreadyReviewed) return ReviewErrors.AlreadyReviewed;
        if (eligibility.EligibleQuoteId is not { } quoteId) return ReviewErrors.QuoteRequired;
        if (rating is < MinRating or > MaxRating) return ReviewErrors.InvalidRating;

        var review = new Review
        {
            ArtisanId = artisanId,
            ClientId = clientId,
            Rating = rating,
            Comment = comment,
            IsVerified = true,
            QuoteId = quoteId,
            CreatedAt = nowUtc
        };
        review.Raise(new ReviewSubmitted(review.Id, artisanId, clientId, rating, nowUtc));
        return review;
    }

    /// <summary>Un utilisateur signale l'avis comme abusif (il sera examiné par un administrateur).</summary>
    public void Report() => IsReported = true;

    /// <summary>Un administrateur masque l'avis : il ne compte plus dans la note ni dans le nombre d'avis.</summary>
    public void Hide(DateTime nowUtc)
    {
        IsHidden = true;
        Raise(new ReviewHidden(Id, ArtisanId, nowUtc));
    }
}

/// <summary>
/// Ce que l'on sait du client et de l'artisan au moment où le client veut laisser un avis :
/// l'artisan existe-t-il, le client l'a-t-il déjà noté, et quel devis ouvre droit à un avis vérifié.
/// </summary>
public sealed record ReviewEligibility(bool ArtisanExists, bool AlreadyReviewed, Guid? EligibleQuoteId);
