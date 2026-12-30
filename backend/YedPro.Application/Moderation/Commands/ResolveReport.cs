namespace YedPro.Application.Moderation.Commands;

/// <summary>
/// L'administrateur traite un signalement : dismiss (rejeter), delete (supprimer le contenu) ou suspend
/// (suspendre l'auteur). La décision s'applique à tous les signalements ouverts sur la même cible.
/// </summary>
public sealed record ResolveReportCommand(Guid AdminId, Guid ReportId, string? Action) : ICommand;

internal sealed class ResolveReportHandler(IReportRepository reports, IReportTargets targets,
    IAccountSuspension accounts, ISuspensionRepository suspensions, TimeProvider clock) : ICommandHandler<ResolveReportCommand>
{
    public async Task<Result<Unit>> Handle(ResolveReportCommand cmd, CancellationToken ct)
    {
        var report = await reports.GetAsync(cmd.ReportId, ct);
        if (report is null) return Error.NotFound();

        var decision = report.Decide(cmd.Action);
        if (decision.IsFailure) return decision.Error;

        switch (decision.Value)
        {
            case ReportDecision.DeleteContent when report.TargetType == ReportTargetType.Post:
                await targets.DeletePostAsync(report.TargetId, ct);
                break;
            case ReportDecision.DeleteContent when report.TargetType == ReportTargetType.Listing:
                await targets.DeleteListingAsync(report.TargetId, ct);
                break;
            case ReportDecision.DeleteContent:
                await targets.DeleteCommentAsync(report.TargetId, ct);
                break;
            case ReportDecision.SuspendAuthor:
                var suspended = await SuspendAuthorAsync(report, cmd.AdminId, ct);
                if (suspended.IsFailure) return suspended.Error;
                break;
        }

        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var open in await reports.GetOpenOnTargetAsync(report.TargetType, report.TargetId, ct))
            open.Close(decision.Value, now);
        return Unit.Value;
    }

    /// <summary>L'auteur du contenu (ou le compte signalé) est suspendu, sauf s'il est administrateur. Le motif est celui du signalement.</summary>
    private async Task<Result> SuspendAuthorAsync(Report report, Guid adminId, CancellationToken ct)
    {
        var authorId = await targets.FindAuthorAsync(report.TargetType, report.TargetId, ct);
        if (authorId is not { } author) return ReportErrors.AuthorNotFound;
        return await AccountSuspender.SuspendAsync(accounts, suspensions, author, adminId, report.Reason,
            clock.GetUtcNow().UtcDateTime, ct);
    }
}
