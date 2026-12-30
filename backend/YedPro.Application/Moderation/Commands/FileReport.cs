namespace YedPro.Application.Moderation.Commands;

/// <summary>Un utilisateur signale une publication, un commentaire, une annonce ou une personne.</summary>
public sealed record FileReportCommand(Guid ReporterId, ReportTargetType TargetType, Guid TargetId,
    string? Reason, string? Details) : ICommand;

internal sealed class FileReportHandler(IReportRepository reports, IReportTargets targets, TimeProvider clock)
    : ICommandHandler<FileReportCommand>
{
    public async Task<Result<Unit>> Handle(FileReportCommand cmd, CancellationToken ct)
    {
        var report = Report.File(cmd.ReporterId, cmd.TargetType, cmd.TargetId, cmd.Reason, cmd.Details,
            clock.GetUtcNow().UtcDateTime);
        if (report.IsFailure) return report.Error;
        if (!await targets.ExistsAsync(cmd.TargetType, cmd.TargetId, ct)) return ReportErrors.TargetNotFound;

        // Un seul signalement ouvert par personne et par cible : un nouveau signalement est alors ignoré.
        if (!await reports.HasOpenReportAsync(cmd.ReporterId, cmd.TargetType, cmd.TargetId, ct))
            reports.Add(report.Value);
        return Unit.Value;
    }
}
