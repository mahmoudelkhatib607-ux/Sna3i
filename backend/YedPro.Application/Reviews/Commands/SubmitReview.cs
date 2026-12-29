using YedPro.Application.Artisans;

namespace YedPro.Application.Reviews.Commands;

/// <summary>Un client laisse un avis vérifié (après un devis accepté, un seul par artisan).</summary>
public sealed record SubmitReviewCommand(Guid ClientId, Guid ArtisanId, int Rating, string? Comment) : ICommand<ReviewDto>;

internal sealed class SubmitReviewHandler(
    IReviewRepository reviews,
    IArtisanProfileRepository artisans,
    IUserDirectory users,
    TimeProvider clock) : ICommandHandler<SubmitReviewCommand, ReviewDto>
{
    public async Task<Result<ReviewDto>> Handle(SubmitReviewCommand cmd, CancellationToken ct)
    {
        var eligibility = new ReviewEligibility(
            ArtisanExists: await artisans.ExistsAsync(cmd.ArtisanId, ct),
            AlreadyReviewed: await reviews.ExistsAsync(cmd.ArtisanId, cmd.ClientId, ct),
            EligibleQuoteId: await reviews.FindEligibleQuoteAsync(cmd.ClientId, cmd.ArtisanId, ct));

        var submitted = Review.Submit(cmd.ArtisanId, cmd.ClientId, cmd.Rating, cmd.Comment, eligibility,
            clock.GetUtcNow().UtcDateTime);
        if (submitted.IsFailure) return submitted.Error;

        var review = submitted.Value;
        reviews.Add(review);
        var clientName = await users.GetFullNameAsync(cmd.ClientId, ct) ?? string.Empty;
        return new ReviewDto(review.Id, review.ClientId, clientName, review.Rating, review.Comment, review.CreatedAt)
        {
            IsVerified = review.IsVerified
        };
    }
}
