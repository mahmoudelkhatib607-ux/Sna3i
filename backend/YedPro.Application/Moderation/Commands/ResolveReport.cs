namespace YedPro.Application.Moderation.Commands;

/// <summary>
/// L'administrateur traite un signalement : dismiss (rejeter), delete (supprimer le contenu) ou suspend
/// (suspendre l'auteur). La décision s'applique à tous les signalements ouverts sur la même cible.
/// </summary>
public sealed record ResolveReportCommand(Guid ReportId, string? Action) : ICommand;

internal sealed class ResolveReportHandler(IReportRepository reports, IReportTargets targets,
    IAccountSuspension accounts, TimeProvider clock) : ICommandHandler<ResolveReportCommand>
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
            case ReportDecision.DeleteContent:
                await targets.DeleteCommentAsync(report.TargetId, ct);
                break;
            case ReportDecision.SuspendAuthor:
                var suspended = await SuspendAuthorAsync(report, ct);
                if (suspended.IsFailure) return suspended.Error;
                break;
        }

        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var open in await reports.GetOpenOnTargetAsync(report.TargetType, report.TargetId, ct))
            open.Close(decision.Value, now);
        return Unit.Value;
    }

    /// <summary>L'auteur du contenu (ou le compte signalé) est suspendu, sauf s'il est administrateur.</summary>
    private async Task<Result> SuspendAuthorAsync(Report report, CancellationToken ct)
    {
        var authorId = await targets.FindAuthorAsync(report.TargetType, report.TargetId, ct);
        if (authorId is not { } author) return ReportErrors.AuthorNotFound;
        if (!await accounts.ExistsAsync(author, ct)) return Error.NotFound();
        if (await accounts.IsAdministratorAsync(author, ct)) return ReportErrors.CannotSuspendAdmin;

        await accounts.SuspendAsync(author, ct);
        return Result.Success();
    }
}
