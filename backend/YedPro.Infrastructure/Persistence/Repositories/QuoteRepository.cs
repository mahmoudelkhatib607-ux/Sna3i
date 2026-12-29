using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class QuoteRepository(AppDbContext db) : IQuoteRepository
{
    public Task<Quote?> GetAsync(Guid id, CancellationToken ct = default) =>
        db.Quotes.Include(q => q.Lines).Include(q => q.Conversation).FirstOrDefaultAsync(q => q.Id == id, ct);

    public void Add(Quote quote) => db.Quotes.Add(quote);

    public Task<int> CountIssuedByArtisanSinceAsync(Guid artisanId, DateTime sinceUtc, CancellationToken ct = default) =>
        db.Quotes.CountAsync(q => q.ArtisanId == artisanId && q.CreatedAt >= sinceUtc, ct);
}
