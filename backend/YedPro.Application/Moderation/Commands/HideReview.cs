namespace YedPro.Application.Moderation.Commands;

/// <summary>L'administrateur masque un avis signalé (il ne compte plus dans la note de l'artisan).</summary>
public sealed record HideReviewCommand(Guid AdminId, Guid ReviewId) : ICommand;

internal sealed class HideReviewHandler(IReviewRepository reviews, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<HideReviewCommand>
{
    public async Task<Result<Unit>> Handle(HideReviewCommand cmd, CancellationToken ct)
    {
        var review = await reviews.GetAsync(cmd.ReviewId, ct);
        if (review is null) return Error.NotFound();
        review.Hide(clock.GetUtcNow().UtcDateTime); // la note de l'artisan suit par l'événement ReviewHidden
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.ReviewHidden, review.ClientId, review.Comment, null, ct);
        return Unit.Value;
    }
}
