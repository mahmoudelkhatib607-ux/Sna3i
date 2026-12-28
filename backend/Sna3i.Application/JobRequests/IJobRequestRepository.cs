namespace Sna3i.Application.JobRequests;

public interface IJobRequestRepository
{
    Task<JobRequest?> GetAsync(Guid id, CancellationToken ct = default);

    /// <summary>
    /// Demande de travaux à rattacher à un devis : celle indiquée si l'artisan y a répondu dans cette
    /// conversation, sinon la dernière demande encore ouverte à laquelle il a répondu ici.
    /// </summary>
    Task<Guid?> FindForQuoteAsync(Guid conversationId, Guid artisanId, Guid? requestedId, CancellationToken ct = default);
}
