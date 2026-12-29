namespace YedPro.Application.JobRequests;

/// <summary>Dépôt de l'agrégat Demande de travaux (écriture).</summary>
public interface IJobRequestRepository
{
    Task<JobRequest?> GetAsync(Guid id, CancellationToken ct = default);

    /// <summary>Demande avec les réponses des artisans (pour en enregistrer une nouvelle).</summary>
    Task<JobRequest?> GetWithResponsesAsync(Guid id, CancellationToken ct = default);

    void Add(JobRequest jobRequest);

    /// <summary>Demandes publiées par le client après cette date (limite quotidienne).</summary>
    Task<int> CountPublishedSinceAsync(Guid clientId, DateTime sinceUtc, CancellationToken ct = default);

    /// <summary>
    /// Demande de travaux à rattacher à un devis : celle indiquée si l'artisan y a répondu dans cette
    /// conversation, sinon la dernière demande encore ouverte à laquelle il a répondu ici.
    /// </summary>
    Task<Guid?> FindForQuoteAsync(Guid conversationId, Guid artisanId, Guid? requestedId, CancellationToken ct = default);
}
