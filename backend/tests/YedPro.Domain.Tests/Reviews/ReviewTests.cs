using YedPro.Domain.Reviews;

namespace YedPro.Domain.Tests.Reviews;

public class ReviewTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid Artisan = Guid.NewGuid();
    private static readonly Guid Client = Guid.NewGuid();
    private static readonly Guid QuoteId = Guid.NewGuid();

    private static ReviewEligibility Eligible => new(ArtisanExists: true, AlreadyReviewed: false, EligibleQuoteId: QuoteId);

    private static Result<Review> Submit(Guid? artisan = null, Guid? client = null, int rating = 5,
        string? comment = "Travail propre", ReviewEligibility? eligibility = null) =>
        Review.Submit(artisan ?? Artisan, client ?? Client, rating, comment, eligibility ?? Eligible, Now);

    [Fact]
    public void Un_client_laisse_un_avis_verifie_apres_un_devis_accepte()
    {
        var result = Submit();

        Assert.True(result.IsSuccess);
        var review = result.Value;
        Assert.NotEqual(Guid.Empty, review.Id);
        Assert.Equal(Artisan, review.ArtisanId);
        Assert.Equal(Client, review.ClientId);
        Assert.Equal(5, review.Rating);
        Assert.Equal("Travail propre", review.Comment);
        Assert.True(review.IsVerified);
        Assert.Equal(QuoteId, review.QuoteId);
        Assert.Equal(Now, review.CreatedAt);
        Assert.False(review.IsReported);
        Assert.False(review.IsHidden);

        var submitted = Assert.IsType<ReviewSubmitted>(Assert.Single(review.GetDomainEvents()));
        Assert.Equal(new ReviewSubmitted(review.Id, Artisan, Client, 5, Now), submitted);
    }

    [Fact]
    public void Un_artisan_ne_peut_pas_se_noter_lui_meme()
    {
        var result = Submit(artisan: Artisan, client: Artisan);

        Assert.Equal(ReviewErrors.SelfReview, result.Error);
    }

    [Fact]
    public void Les_regles_sont_verifiees_dans_l_ordre_du_contrat_http()
    {
        // 400 (soi-même) avant 404 (artisan) avant 409 (doublon) avant 403 (pas de devis) avant la note.
        var nothing = new ReviewEligibility(ArtisanExists: false, AlreadyReviewed: true, EligibleQuoteId: null);
        Assert.Equal(ReviewErrors.SelfReview, Submit(client: Artisan, rating: 9, eligibility: nothing).Error);
        Assert.Equal(ReviewErrors.ArtisanNotFound, Submit(rating: 9, eligibility: nothing).Error);
        Assert.Equal(ReviewErrors.AlreadyReviewed, Submit(rating: 9, eligibility: nothing with { ArtisanExists = true }).Error);
        Assert.Equal(ReviewErrors.QuoteRequired,
            Submit(rating: 9, eligibility: nothing with { ArtisanExists = true, AlreadyReviewed = false }).Error);
        Assert.Equal(ReviewErrors.InvalidRating, Submit(rating: 9).Error);
    }

    [Fact]
    public void Un_seul_avis_par_client_et_par_artisan()
    {
        var result = Submit(eligibility: Eligible with { AlreadyReviewed = true });

        Assert.Equal(ReviewErrors.AlreadyReviewed, result.Error);
        Assert.Equal(ErrorType.Conflict, result.Error.Type);
    }

    [Fact]
    public void Sans_devis_accepte_l_avis_est_refuse()
    {
        var result = Submit(eligibility: Eligible with { EligibleQuoteId = null });

        Assert.Equal(ReviewErrors.QuoteRequired, result.Error);
        Assert.Equal(ErrorType.Forbidden, result.Error.Type);
        Assert.NotNull(result.Error.Message);
    }

    [Fact]
    public void Artisan_inexistant()
    {
        var result = Submit(eligibility: Eligible with { ArtisanExists = false });

        Assert.Equal(ReviewErrors.ArtisanNotFound, result.Error);
        Assert.Equal(ErrorType.NotFound, result.Error.Type);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    [InlineData(-1)]
    public void La_note_va_de_1_a_5(int rating)
    {
        Assert.Equal(ReviewErrors.InvalidRating, Submit(rating: rating).Error);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    [InlineData(5)]
    public void Les_notes_de_1_a_5_sont_acceptees(int rating)
    {
        Assert.Equal(rating, Submit(rating: rating).Value.Rating);
    }

    [Fact]
    public void Le_commentaire_est_facultatif_et_garde_tel_quel()
    {
        Assert.Null(Submit(comment: null).Value.Comment);
        Assert.Equal("  Bien  ", Submit(comment: "  Bien  ").Value.Comment);
    }

    [Fact]
    public void Un_avis_signale_puis_masque()
    {
        var review = Submit().Value;

        review.Report();
        Assert.True(review.IsReported);
        Assert.False(review.IsHidden);

        review.Hide(DateTime.UtcNow);
        Assert.True(review.IsHidden);
    }

    [Fact]
    public void Un_avis_cree_par_le_jeu_de_donnees_a_un_identifiant()
    {
        Assert.NotEqual(Guid.Empty, new Review().Id);
        Assert.NotEqual(new Review().Id, new Review().Id);
    }
}
