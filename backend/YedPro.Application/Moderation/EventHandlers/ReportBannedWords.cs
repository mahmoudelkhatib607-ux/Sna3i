using YedPro.Application.Moderation.Commands;

namespace YedPro.Application.Moderation.EventHandlers;

/// <summary>
/// Chaque contenu public (publication, partage, commentaire, annonce, demande de travaux, story, avis) est comparé aux mots
/// interdits. S'il en contient un, il est signalé à l'administration dans la même transaction ; il reste visible en attendant
/// sa décision. Les insultes sont refusées avant d'arriver ici (RefuseInsultsBehavior). Un message privé n'est jamais signalé.
/// </summary>
internal sealed class ReportBannedWords(IBannedWordRepository words, IReportRepository reports, IReviewRepository reviews, TimeProvider clock)
    : IDomainEventHandler<PostPublished>, IDomainEventHandler<PostShared>, IDomainEventHandler<PostCommented>, IDomainEventHandler<ListingWritten>,
      IDomainEventHandler<JobRequestPublished>, IDomainEventHandler<StoryPublished>, IDomainEventHandler<ReviewSubmitted>
{
    public Task Handle(PostPublished e, CancellationToken ct) => CheckAsync(ReportTargetType.Post, e.PostId, e.Description, ct);

    public Task Handle(PostShared e, CancellationToken ct) => CheckAsync(ReportTargetType.Post, e.ShareId, e.Text, ct);

    public Task Handle(PostCommented e, CancellationToken ct) => CheckAsync(ReportTargetType.Comment, e.CommentId, e.Body, ct);

    public Task Handle(ListingWritten e, CancellationToken ct) =>
        CheckAsync(ReportTargetType.Listing, e.ListingId, e.Title + "\n" + e.Description, ct);

    public Task Handle(JobRequestPublished e, CancellationToken ct) =>
        CheckAsync(ReportTargetType.JobRequest, e.JobRequestId, e.Title + "\n" + e.Description, ct);

    public Task Handle(StoryPublished e, CancellationToken ct) => CheckAsync(ReportTargetType.Story, e.StoryId, e.Caption, ct);

    /// <summary>Un avis rejoint la liste des avis signalés, d'où l'administrateur peut le masquer.</summary>
    public async Task Handle(ReviewSubmitted e, CancellationToken ct)
    {
        var review = await reviews.GetAsync(e.ReviewId, ct);
        if (review is not null && await FindAsync(review.Comment, ct) is not null) review.Report();
    }

    private async Task CheckAsync(ReportTargetType type, Guid id, string? text, CancellationToken ct)
    {
        var found = await FindAsync(text, ct);
        if (found is null || await reports.HasOpenAutomaticReportAsync(type, id, ct)) return;
        reports.Add(Report.FileAutomatically(type, id, found.Text, clock.GetUtcNow().UtcDateTime));
    }

    private async Task<BannedWord?> FindAsync(string? text, CancellationToken ct)
    {
        var plain = PlainWords.Of(Mentions.ToPlainText(text));
        return plain.Length == 0 ? null : (await words.AllAsync(ct)).FirstOrDefault(w => PlainWords.Contains(plain, w.Plain));
    }
}
