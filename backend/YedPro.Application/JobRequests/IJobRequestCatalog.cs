namespace YedPro.Application.JobRequests;

/// <summary>Données de référence (métiers, villes) vues par les demandes de travaux.</summary>
public interface IJobRequestCatalog
{
    Task<bool> TradeExistsAsync(int tradeId, CancellationToken ct = default);
    Task<bool> CityExistsAsync(int cityId, CancellationToken ct = default);

    /// <summary>Nom du métier (clé de traduction).</summary>
    Task<string> GetTradeNameAsync(int tradeId, CancellationToken ct = default);

    /// <summary>Nom de la ville (clé de traduction), ou null si elle n'existe pas.</summary>
    Task<string?> GetCityNameAsync(int cityId, CancellationToken ct = default);
}
