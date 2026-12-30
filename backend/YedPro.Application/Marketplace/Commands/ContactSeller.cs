namespace YedPro.Application.Marketplace.Commands;

/// <summary>
/// L'acheteur écrit au vendeur : leur conversation est ouverte (ou retrouvée) et reçoit la carte de l'annonce suivie
/// du message. Écrire deux fois pour la même annonce renvoie la même conversation, sans nouveau message.
/// </summary>
public sealed record ContactSellerCommand(Guid BuyerId, Guid ListingId, string Message) : ICommand<ListingInquiryResult>;

/// <summary>Conversation où retrouver le message ; <paramref name="Already"/> si l'acheteur avait déjà écrit.</summary>
public sealed record ListingInquiryResult(Guid ConversationId, bool Already);

internal sealed class ContactSellerHandler(IListingRepository listings, IListingMessaging messaging, TimeProvider clock)
    : ICommandHandler<ContactSellerCommand, ListingInquiryResult>
{
    public async Task<Result<ListingInquiryResult>> Handle(ContactSellerCommand cmd, CancellationToken ct)
    {
        var listing = await listings.GetAsync(cmd.ListingId, ct);
        if (listing is null || !await listings.IsVisibleAsync(cmd.ListingId, cmd.BuyerId, ct)) return Error.NotFound();

        if (await messaging.FindInquiryAsync(cmd.BuyerId, listing.Id, ct) is { } existing)
            return new ListingInquiryResult(existing, Already: true);

        var allowed = listing.CanBeInquiredBy(cmd.BuyerId);
        if (allowed.IsFailure) return allowed.Error;
        if (string.IsNullOrWhiteSpace(cmd.Message)) return ConversationErrors.EmptyMessage;

        var now = clock.GetUtcNow().UtcDateTime;
        var conversationId = await messaging.PostInquiryAsync(cmd.BuyerId, listing.SellerId, listing.Id, cmd.Message.Trim(), now, ct);
        var recorded = listing.RecordInquiry(cmd.BuyerId, conversationId, now);
        if (recorded.IsFailure) return recorded.Error;
        return new ListingInquiryResult(conversationId, Already: false);
    }
}
