namespace YedPro.Application.JobRequests.Commands;

/// <summary>Le client publie une demande de travaux ; renvoie son identifiant (les artisans du métier sont prévenus).</summary>
public sealed record PublishJobRequestCommand(
    Guid ClientId,
    int TradeId,
    int? CityId,
    string Title,
    string Description,
    decimal? Budget,
    bool IsUrgent,
    DateTime? PreferredDate,
    IReadOnlyList<string> PhotoUrls) : ICommand<Guid>;

internal sealed class PublishJobRequestHandler(IJobRequestRepository jobs, IJobRequestCatalog catalog, TimeProvider clock)
    : ICommandHandler<PublishJobRequestCommand, Guid>
{
    public async Task<Result<Guid>> Handle(PublishJobRequestCommand cmd, CancellationToken ct)
    {
        if (!await catalog.TradeExistsAsync(cmd.TradeId, ct)) return JobRequestErrors.UnknownTrade;
        if (cmd.CityId is { } cityId && !await catalog.CityExistsAsync(cityId, ct)) return JobRequestErrors.UnknownCity;

        var now = clock.GetUtcNow().UtcDateTime;
        var publishedLast24h = await jobs.CountPublishedSinceAsync(cmd.ClientId, now.AddDays(-1), ct);
        var job = JobRequest.Publish(cmd.ClientId, cmd.TradeId, cmd.CityId, cmd.Title, cmd.Description, cmd.Budget,
            cmd.IsUrgent, cmd.PreferredDate, cmd.PhotoUrls, publishedLast24h, now);
        if (job.IsFailure) return job.Error;

        jobs.Add(job.Value);
        return job.Value.Id;
    }
}
