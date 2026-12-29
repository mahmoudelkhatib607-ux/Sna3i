using Microsoft.EntityFrameworkCore;
using YedPro.Application.Quotes.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Quotes;

internal sealed class GetConversationQuotesHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<GetConversationQuotesQuery, IReadOnlyList<QuoteDto>>
{
    public async Task<Result<IReadOnlyList<QuoteDto>>> Handle(GetConversationQuotesQuery query, CancellationToken ct)
    {
        var conversation = await db.Conversations.AsNoTracking()
            .Where(c => c.Id == query.ConversationId)
            .Select(c => new { c.ClientId, c.ArtisanId })
            .FirstOrDefaultAsync(ct);
        if (conversation is null) return Error.NotFound();
        if (conversation.ClientId != query.UserId && conversation.ArtisanId != query.UserId) return Error.Forbidden();

        var quotes = await db.Quotes.AsNoTracking()
            .Where(q => q.ConversationId == query.ConversationId)
            .Include(q => q.Lines)
            .OrderByDescending(q => q.CreatedAt)
            .ToListAsync(ct);
        var now = clock.GetUtcNow().UtcDateTime;
        return Result.Success<IReadOnlyList<QuoteDto>>(quotes.Select(q => QuoteMapper.ToDto(q, now)).ToList());
    }
}

internal sealed class GetQuoteRevisionsHandler(AppDbContext db)
    : IQueryHandler<GetQuoteRevisionsQuery, IReadOnlyList<QuoteRevisionDto>>
{
    public async Task<Result<IReadOnlyList<QuoteRevisionDto>>> Handle(GetQuoteRevisionsQuery query, CancellationToken ct)
    {
        var parties = await db.Quotes.Where(q => q.Id == query.QuoteId)
            .Select(q => new { q.ArtisanId, q.Conversation.ClientId }).FirstOrDefaultAsync(ct);
        if (parties is null) return Error.NotFound();
        if (parties.ClientId != query.UserId && parties.ArtisanId != query.UserId) return Error.Forbidden();

        var revisions = await db.QuoteRevisions.AsNoTracking()
            .Where(r => r.QuoteId == query.QuoteId).OrderByDescending(r => r.Version).ToListAsync(ct);
        return Result.Success<IReadOnlyList<QuoteRevisionDto>>(revisions.Select(QuoteMapper.ToDto).ToList());
    }
}

internal sealed class GetQuoteDocumentHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<GetQuoteDocumentQuery, QuoteDocumentDto>
{
    public async Task<Result<QuoteDocumentDto>> Handle(GetQuoteDocumentQuery query, CancellationToken ct)
    {
        var q = await db.Quotes.AsNoTracking()
            .Include(x => x.Lines)
            .Include(x => x.Conversation).ThenInclude(c => c.Client).ThenInclude(u => u.City)
            .Include(x => x.Artisan).ThenInclude(u => u.City)
            .FirstOrDefaultAsync(x => x.Id == query.QuoteId, ct);
        if (q is null) return Error.NotFound();
        if (q.Conversation.ClientId != query.UserId && q.ArtisanId != query.UserId) return Error.Forbidden();

        var trades = await db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == q.ArtisanId)
            .Select(t => t.Trade.Name).ToArrayAsync(ct);
        var verified = await db.ArtisanProfiles.Where(p => p.UserId == q.ArtisanId)
            .Select(p => p.IsVerified).FirstOrDefaultAsync(ct);

        return new QuoteDocumentDto(QuoteMapper.ToDto(q, clock.GetUtcNow().UtcDateTime),
            q.Artisan.FullName, q.Artisan.City?.Name,
            q.Artisan.PhoneNumberConfirmed ? q.Artisan.PhoneNumber : null, q.Artisan.Email,
            trades, verified,
            q.Conversation.Client.FullName, q.Conversation.Client.City?.Name);
    }
}
