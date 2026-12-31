using Microsoft.EntityFrameworkCore;
using YedPro.Application.Catalog;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class CatalogRepository(AppDbContext db) : ICatalogRepository
{
    public async Task<Trade?> GetTradeAsync(int id, CancellationToken ct = default) => await db.Trades.FindAsync([id], ct);

    public Task<bool> TradeNameTakenAsync(string name, string slug, int exceptId, CancellationToken ct = default) =>
        db.Trades.AnyAsync(t => t.Id != exceptId && (t.Name == name || t.Slug == slug), ct);

    public async Task<bool> IsTradeUsedAsync(int id, CancellationToken ct = default) =>
        await db.ArtisanTrades.AnyAsync(t => t.TradeId == id, ct) || await db.Posts.AnyAsync(p => p.TradeId == id, ct)
        || await db.JobRequests.AnyAsync(j => j.TradeId == id, ct);

    public Task<bool> HasOtherVisibleTradeAsync(int id, CancellationToken ct = default) =>
        db.Trades.AnyAsync(t => t.Id != id && !t.IsArchived, ct);

    public void Add(Trade trade) => db.Trades.Add(trade);

    public void Remove(Trade trade) => db.Trades.Remove(trade);

    public async Task<ListingCategory?> GetCategoryAsync(int id, CancellationToken ct = default) =>
        await db.ListingCategories.FindAsync([id], ct);

    public Task<bool> CategoryNameTakenAsync(string name, int exceptId, CancellationToken ct = default) =>
        db.ListingCategories.AnyAsync(c => c.Id != exceptId && c.Name == name, ct);

    public Task<bool> IsCategoryUsedAsync(int id, CancellationToken ct = default) => db.Listings.AnyAsync(l => l.CategoryId == id, ct);

    public Task<bool> HasOtherVisibleCategoryAsync(int id, CancellationToken ct = default) =>
        db.ListingCategories.AnyAsync(c => c.Id != id && !c.IsArchived, ct);

    public async Task<int> NextCategoryIdAsync(CancellationToken ct = default) =>
        (await db.ListingCategories.MaxAsync(c => (int?)c.Id, ct) ?? StandardCategories.Other) + 1;

    public void Add(ListingCategory category) => db.ListingCategories.Add(category);

    public void Remove(ListingCategory category) => db.ListingCategories.Remove(category);
}
