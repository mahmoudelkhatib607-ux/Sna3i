using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

/// <summary>
/// Adaptateur du port <see cref="IListingMessaging"/> : la conversation (contexte Messagerie) crée elle-même
/// la carte de l'annonce et le message de l'acheteur.
/// </summary>
internal sealed class ListingMessaging(AppDbContext db) : IListingMessaging
{
    public Task<Guid?> FindInquiryAsync(Guid buyerId, Guid listingId, CancellationToken ct = default) =>
        CardOf(db, buyerId, listingId).Select(m => (Guid?)m.ConversationId).FirstOrDefaultAsync(ct);

    /// <summary>Carte envoyée par cet acheteur pour cette annonce.</summary>
    public static IQueryable<Message> CardOf(AppDbContext db, Guid buyerId, Guid listingId)
    {
        var id = listingId.ToString();
        return db.Messages.AsNoTracking().Where(m => m.AttachmentType == AttachmentTypes.Listing && m.AttachmentUrl == id && m.SenderId == buyerId
            && (m.Conversation.ClientId == buyerId || m.Conversation.ArtisanId == buyerId));
    }

    public async Task<Guid> PostInquiryAsync(Guid buyerId, Guid sellerId, Guid listingId, string message, DateTime nowUtc,
        CancellationToken ct = default)
    {
        // Les deux personnes ont pu se parler avant, dans un sens ou dans l'autre : même discussion.
        var conversation = await db.Conversations
            .Where(c => (c.ClientId == buyerId && c.ArtisanId == sellerId) || (c.ClientId == sellerId && c.ArtisanId == buyerId))
            .OrderByDescending(c => c.LastMessageAt).FirstOrDefaultAsync(ct);
        if (conversation is null)
        {
            conversation = Conversation.Open(buyerId, sellerId, nowUtc).Value; // jamais soi-même : vérifié par l'annonce
            db.Conversations.Add(conversation);
        }

        var (card, text) = conversation.InquireAbout(buyerId, listingId, message, nowUtc);
        db.Messages.AddRange(card, text);
        return conversation.Id;
    }

    public async Task<IReadOnlyList<MessageDto>> GetInquiryMessagesAsync(Guid conversationId, Guid buyerId, Guid listingId,
        CancellationToken ct = default)
    {
        var card = await CardOf(db, buyerId, listingId).FirstOrDefaultAsync(ct);
        if (card is null) return [];
        var text = await db.Messages.AsNoTracking()
            .Where(m => m.ConversationId == conversationId && m.SenderId == buyerId && m.SentAt > card.SentAt)
            .OrderBy(m => m.SentAt).FirstOrDefaultAsync(ct);
        return text is null ? [MessageMapper.ToDto(card)] : [MessageMapper.ToDto(card), MessageMapper.ToDto(text)];
    }
}
