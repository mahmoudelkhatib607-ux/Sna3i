using YedPro.Application.Moderation.Commands;

namespace YedPro.Application.Moderation.EventHandlers;

/// <summary>
/// Chaque publication, partage, commentaire ou annonce est comparé aux mots interdits. S'il en contient un, il est signalé
/// à l'administration dans la même transaction ; il reste visible en attendant sa décision. Les messages privés ne sont pas lus.
/// </summary>
internal sealed class ReportBannedWords(IBannedWordRepository words, IReportRepository reports, TimeProvider clock)
    : IDomainEventHandler<PostPublished>, IDomainEventHandler<PostShared>, IDomainEventHandler<PostCommented>, IDomainEventHandler<ListingWritten>
{
    public Task Handle(PostPublished e, CancellationToken ct) => CheckAsync(ReportTargetType.Post, e.PostId, e.Description, ct);

    public Task Handle(PostShared e, CancellationToken ct) => CheckAsync(ReportTargetType.Post, e.ShareId, e.Text, ct);

    public Task Handle(PostCommented e, CancellationToken ct) => CheckAsync(ReportTargetType.Comment, e.CommentId, e.Body, ct);

    public Task Handle(ListingWritten e, CancellationToken ct) =>
        CheckAsync(ReportTargetType.Listing, e.ListingId, e.Title + "\n" + e.Description, ct);

    private async Task CheckAsync(ReportTargetType type, Guid id, string? text, CancellationToken ct)
    {
        var plain = PlainWords.Of(Mentions.ToPlainText(text));
        if (plain.Length == 0) return;
        var found = (await words.AllAsync(ct)).FirstOrDefault(w => PlainWords.Contains(plain, w.Plain));
        if (found is null || await reports.HasOpenAutomaticReportAsync(type, id, ct)) return;
        reports.Add(Report.FileAutomatically(type, id, found.Text, clock.GetUtcNow().UtcDateTime));
    }
}
