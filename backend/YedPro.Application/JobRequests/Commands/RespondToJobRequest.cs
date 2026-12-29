namespace YedPro.Application.JobRequests.Commands;

/// <summary>
/// L'artisan répond à une demande ouverte : la conversation avec le client est ouverte (ou retrouvée)
/// et reçoit une carte « demande de travaux » suivie de son message. Répondre deux fois renvoie la même conversation.
/// </summary>
public sealed record RespondToJobRequestCommand(Guid ArtisanId, Guid JobRequestId, string Message) : ICommand<JobResponseResult>;

/// <summary>Conversation où retrouver la réponse ; <paramref name="Already"/> si l'artisan avait déjà répondu.</summary>
public sealed record JobResponseResult(Guid ConversationId, bool Already);

internal sealed class RespondToJobRequestHandler(
    IJobRequestRepository jobs,
    IJobResponseMessaging messaging,
    IBlockingRules blocking,
    TimeProvider clock) : ICommandHandler<RespondToJobRequestCommand, JobResponseResult>
{
    public async Task<Result<JobResponseResult>> Handle(RespondToJobRequestCommand cmd, CancellationToken ct)
    {
        var job = await jobs.GetWithResponsesAsync(cmd.JobRequestId, ct);
        if (job is null) return Error.NotFound();
        var allowed = job.CanBeAnsweredBy(cmd.ArtisanId);
        if (allowed.IsFailure) return allowed.Error;
        if (await blocking.IsBlockedEitherWayAsync(cmd.ArtisanId, job.ClientId, ct)) return Error.NotFound();

        if (job.ResponseOf(cmd.ArtisanId) is { } existing)
            return new JobResponseResult(existing.ConversationId, Already: true);

        var now = clock.GetUtcNow().UtcDateTime;
        var conversationId = await messaging.PostResponseAsync(job.ClientId, cmd.ArtisanId, job.Id, cmd.Message.Trim(), now, ct);
        var response = job.RecordResponse(cmd.ArtisanId, conversationId, now);
        if (response.IsFailure) return response.Error;

        return new JobResponseResult(conversationId, Already: false);
    }
}
