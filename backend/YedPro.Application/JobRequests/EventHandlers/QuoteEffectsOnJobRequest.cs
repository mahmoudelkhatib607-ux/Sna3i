namespace YedPro.Application.JobRequests.EventHandlers;

/// <summary>Devis accepté sur une demande de travaux : la demande (encore ouverte) est attribuée à l'artisan.</summary>
internal sealed class AssignJobRequestWhenQuoteAccepted(IJobRequestRepository jobs) : IDomainEventHandler<QuoteAccepted>
{
    public async Task Handle(QuoteAccepted e, CancellationToken ct)
    {
        if (e.JobRequestId is not { } id) return;
        var job = await jobs.GetAsync(id, ct);
        job?.AssignTo(e.ArtisanId);
    }
}

/// <summary>Travaux terminés : la demande de travaux liée est clôturée.</summary>
internal sealed class CloseJobRequestWhenWorkCompleted(IJobRequestRepository jobs) : IDomainEventHandler<QuoteCompleted>
{
    public async Task Handle(QuoteCompleted e, CancellationToken ct)
    {
        if (e.JobRequestId is not { } id) return;
        var job = await jobs.GetAsync(id, ct);
        job?.Close(e.OccurredAt);
    }
}
