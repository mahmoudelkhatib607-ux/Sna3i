namespace YedPro.Application.JobRequests.Commands;

/// <summary>L'auteur clôture sa demande (sans effet si elle l'est déjà).</summary>
public sealed record CloseJobRequestCommand(Guid ClientId, Guid JobRequestId) : ICommand;

/// <summary>L'auteur rouvre sa demande clôturée sans artisan retenu (sinon, sans effet).</summary>
public sealed record ReopenJobRequestCommand(Guid ClientId, Guid JobRequestId) : ICommand;

internal sealed class CloseJobRequestHandler(IJobRequestRepository jobs, TimeProvider clock)
    : ICommandHandler<CloseJobRequestCommand>, ICommandHandler<ReopenJobRequestCommand>
{
    public async Task<Result<Unit>> Handle(CloseJobRequestCommand cmd, CancellationToken ct)
    {
        var job = await jobs.GetAsync(cmd.JobRequestId, ct);
        if (job is null) return Error.NotFound();
        return job.CloseBy(cmd.ClientId, clock.GetUtcNow().UtcDateTime).ToUnit();
    }

    public async Task<Result<Unit>> Handle(ReopenJobRequestCommand cmd, CancellationToken ct)
    {
        var job = await jobs.GetAsync(cmd.JobRequestId, ct);
        if (job is null) return Error.NotFound();
        return job.ReopenBy(cmd.ClientId).ToUnit();
    }
}
