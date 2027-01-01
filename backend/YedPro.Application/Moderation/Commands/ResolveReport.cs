namespace YedPro.Application.Moderation.Commands;

/// <summary>
/// L'administrateur traite un signalement : dismiss (rejeter), delete (supprimer le contenu) ou suspend
/// (suspendre l'auteur). La décision s'applique à tous les signalements ouverts sur la même cible.
/// </summary>
public sealed record ResolveReportCommand(Guid AdminId, Guid ReportId, string? Action, string? Reason = null, int? Days = null) : ICommand;

internal sealed class ResolveReportHandler(IReportRepository reports, IReportTargets targets,
    IAccountSuspension accounts, ISuspensionRepository suspensions, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<ResolveReportCommand>
{
    public async Task<Result<Unit>> Handle(ResolveReportCommand cmd, CancellationToken ct)
    {
        var report = await reports.GetAsync(cmd.ReportId, ct);
        if (report is null) return Error.NotFound();

        var decision = report.Decide(cmd.Action);
        if (decision.IsFailure) return decision.Error;

        var target = await targets.DescribeAsync(report.TargetType, report.TargetId, ct);
        switch (decision.Value)
        {
            case ReportDecision.DeleteContent when report.TargetType == ReportTargetType.Post:
                await targets.DeletePostAsync(report.TargetId, ct);
                break;
            case ReportDecision.DeleteContent when report.TargetType == ReportTargetType.Listing:
                await targets.DeleteListingAsync(report.TargetId, ct);
                break;
            case ReportDecision.DeleteContent when report.TargetType == ReportTargetType.JobRequest:
                await targets.DeleteJobRequestAsync(report.TargetId, ct);
                break;
            case ReportDecision.DeleteContent when report.TargetType == ReportTargetType.Story:
                await targets.DeleteStoryAsync(report.TargetId, ct);
                break;
            case ReportDecision.DeleteContent:
                await targets.DeleteCommentAsync(report.TargetId, ct);
                break;
            case ReportDecision.SuspendAuthor:
                var suspended = await SuspendAuthorAsync(report, cmd, ct);
                if (suspended.IsFailure) return suspended.Error;
                break;
        }

        // Une suspension écrit elle-même sa ligne (AccountSuspender) ; un contenu déjà supprimé n'en a pas besoin.
        AdminActionKind? kind = decision.Value switch
        {
            ReportDecision.Dismiss => AdminActionKind.ReportDismissed,
            ReportDecision.SuspendAuthor => null,
            _ when target is null => null,
            _ => report.TargetType switch
            {
                ReportTargetType.Post => AdminActionKind.PostDeleted,
                ReportTargetType.Listing => AdminActionKind.ListingDeleted,
                ReportTargetType.JobRequest => AdminActionKind.JobRequestDeleted,
                ReportTargetType.Story => AdminActionKind.StoryDeleted,
                _ => AdminActionKind.CommentDeleted
            }
        };
        if (kind is { } done)
            await journal.WriteAsync(cmd.AdminId, done, target?.AuthorId, target?.Excerpt, report.Reason, ct);

        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var open in await reports.GetOpenOnTargetAsync(report.TargetType, report.TargetId, ct))
            open.Close(decision.Value, now);
        return Unit.Value;
    }

    /// <summary>L'auteur du contenu (ou le compte signalé) est suspendu, sauf s'il est administrateur. Sans autre motif, c'est celui du signalement.</summary>
    private async Task<Result> SuspendAuthorAsync(Report report, ResolveReportCommand cmd, CancellationToken ct)
    {
        var authorId = await targets.FindAuthorAsync(report.TargetType, report.TargetId, ct);
        if (authorId is not { } author) return ReportErrors.AuthorNotFound;
        return await AccountSuspender.SuspendAsync(accounts, suspensions, journal, author, cmd.AdminId,
            string.IsNullOrWhiteSpace(cmd.Reason) ? report.Reason : cmd.Reason, cmd.Days,
            clock.GetUtcNow().UtcDateTime, ct);
    }
}
