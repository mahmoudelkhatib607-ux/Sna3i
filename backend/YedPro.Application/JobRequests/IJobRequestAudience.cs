namespace YedPro.Application.JobRequests;

/// <summary>Artisans à prévenir d'une nouvelle demande de travaux.</summary>
public interface IJobRequestAudience
{
    /// <summary>
    /// Au plus 100 artisans du métier (hors auteur, blocages et comptes verrouillés) : si la ville est indiquée,
    /// ceux de la ville d'abord puis ceux du gouvernorat ; ensuite les vérifiés, puis les mieux notés.
    /// </summary>
    Task<IReadOnlyList<Guid>> FindArtisansToNotifyAsync(Guid clientId, int tradeId, int? cityId, CancellationToken ct = default);
}
