namespace YedPro.Application.Reviews.Commands;

/// <summary>Un utilisateur signale un avis abusif (l'auteur du signalement n'est pas enregistré).</summary>
public sealed record ReportReviewCommand(Guid ReporterId, Guid ReviewId) : ICommand;

internal sealed class ReportReviewHandler(IReviewRepository reviews) : ICommandHandler<ReportReviewCommand>
{
    public async Task<Result<Unit>> Handle(ReportReviewCommand cmd, CancellationToken ct)
    {
        var review = await reviews.GetAsync(cmd.ReviewId, ct);
        if (review is null) return ReviewErrors.NotFound;

        review.Report();
        return Unit.Value;
    }
}
