using Microsoft.EntityFrameworkCore;
using YedPro.Infrastructure.Persistence.Queries.Marketplace;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class ListingRepository(AppDbContext db) : IListingRepository
{
    public async Task<Listing?> GetAsync(Guid id, CancellationToken ct = default) => await db.Listings.FindAsync([id], ct);

    public void Add(Listing listing) => db.Listings.Add(listing);

    public void Remove(Listing listing) => db.Listings.Remove(listing);

    public Task<bool> IsCategoryOpenAsync(int categoryId, CancellationToken ct = default) =>
        db.ListingCategories.AnyAsync(c => c.Id == categoryId && !c.IsArchived, ct);

    public async Task<bool> CityExistsAsync(int cityId, CancellationToken ct = default) =>
        await db.Cities.FindAsync([cityId], ct) is not null;

    public Task<int> CountPublishedSinceAsync(Guid sellerId, DateTime sinceUtc, CancellationToken ct = default) =>
        db.Listings.CountAsync(l => l.SellerId == sellerId && l.CreatedAt > sinceUtc, ct);

    public Task<bool> IsVisibleAsync(Guid id, Guid userId, CancellationToken ct = default) =>
        ListingProjection.Visible(db, userId).AnyAsync(l => l.Id == id, ct);

    public async Task<SavedListing?> FindSavedAsync(Guid userId, Guid listingId, CancellationToken ct = default) =>
        await db.SavedListings.FindAsync([userId, listingId], ct);

    public void AddSaved(SavedListing saved) => db.SavedListings.Add(saved);

    public Task UnsaveAsync(Guid userId, Guid listingId, CancellationToken ct = default) =>
        db.SavedListings.Where(s => s.UserId == userId && s.ListingId == listingId).ExecuteDeleteAsync(ct);
}
