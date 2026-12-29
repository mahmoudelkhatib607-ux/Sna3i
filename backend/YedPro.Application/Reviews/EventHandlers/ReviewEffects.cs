using YedPro.Application.Artisans;

namespace YedPro.Application.Reviews.EventHandlers;

/// <summary>
/// Avis déposé ou masqué : la note moyenne et le nombre d'avis mis en cache sur le profil sont recalculés
/// dans la même transaction (autres avis visibles, avec le nouvel avis ou sans l'avis masqué).
/// </summary>
internal sealed class RefreshArtisanRatingOnReview(IArtisanProfileRepository artisans, IReviewRepository reviews)
    : IDomainEventHandler<ReviewSubmitted>, IDomainEventHandler<ReviewHidden>
{
    public async Task Handle(ReviewSubmitted e, CancellationToken ct)
    {
        var profile = await artisans.GetAsync(e.ArtisanId, ct);
        if (profile is null) return;

        var (sum, count) = await reviews.GetVisibleRatingTotalsAsync(e.ArtisanId, e.ReviewId, ct);
        profile.ApplyRating(RatingSummary.WithNewRating(sum, count, e.Rating));
    }

    public async Task Handle(ReviewHidden e, CancellationToken ct)
    {
        var profile = await artisans.GetAsync(e.ArtisanId, ct);
        if (profile is null) return;

        var (sum, count) = await reviews.GetVisibleRatingTotalsAsync(e.ArtisanId, e.ReviewId, ct);
        profile.ApplyRating(RatingSummary.FromTotals(sum, count));
    }
}

/// <summary>Nouvel avis : l'artisan est notifié (cloche, temps réel, push).</summary>
internal sealed class NotifyReviewSubmitted(INotificationService notifications) : IPostCommitHandler<ReviewSubmitted>
{
    public Task Handle(ReviewSubmitted e, CancellationToken ct) =>
        notifications.PushAsync(e.ArtisanId, NotificationType.Review, "Nouvel avis",
            Loc.T("Note : {0}/5", e.Rating), $"/artisans/{e.ArtisanId}");
}
