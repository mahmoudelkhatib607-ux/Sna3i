namespace YedPro.Application.Catalog;

/// <summary>Métiers et catégories d'annonces (écriture).</summary>
public interface ICatalogRepository
{
    Task<Trade?> GetTradeAsync(int id, CancellationToken ct = default);
    Task<bool> TradeNameTakenAsync(string name, string slug, int exceptId, CancellationToken ct = default);
    Task<bool> IsTradeUsedAsync(int id, CancellationToken ct = default);
    /// <summary>Métiers visibles, sans compter celui-ci.</summary>
    Task<bool> HasOtherVisibleTradeAsync(int id, CancellationToken ct = default);
    void Add(Trade trade);
    void Remove(Trade trade);

    Task<ListingCategory?> GetCategoryAsync(int id, CancellationToken ct = default);
    Task<bool> CategoryNameTakenAsync(string name, int exceptId, CancellationToken ct = default);
    Task<bool> IsCategoryUsedAsync(int id, CancellationToken ct = default);
    Task<bool> HasOtherVisibleCategoryAsync(int id, CancellationToken ct = default);
    Task<int> NextCategoryIdAsync(CancellationToken ct = default);
    void Add(ListingCategory category);
    void Remove(ListingCategory category);
}
