namespace YedPro.Application.Marketplace.EventHandlers;

/// <summary>
/// Un acheteur a écrit : la carte de l'annonce et son message s'affichent en direct dans la conversation,
/// puis le vendeur est notifié.
/// </summary>
internal sealed class NotifyListingInquired(IListingMessaging messaging, IRealtimeNotifier realtime,
    INotificationService notifications, IUserDirectory users) : IPostCommitHandler<ListingInquired>
{
    public async Task Handle(ListingInquired e, CancellationToken ct)
    {
        foreach (var message in await messaging.GetInquiryMessagesAsync(e.ConversationId, e.BuyerId, e.ListingId, ct))
            await realtime.SendToConversationAsync(e.ConversationId, "ReceiveMessage", [message], ct);

        var buyer = await users.GetFullNameAsync(e.BuyerId, ct) ?? string.Empty;
        await notifications.PushAsync(e.SellerId, NotificationType.Message, "Message pour votre annonce",
            Loc.T("{0} vous écrit pour « {1} ».", buyer, e.Title), MessagingTexts.ConversationLink(e.ConversationId),
            new PushOptions(Tag: $"msg-{e.ConversationId}", Type: "message", Urgency: "high"));
    }
}

/// <summary>Le vendeur apprend que son annonce a été retirée (avec le motif) ou remise en ligne par un administrateur.</summary>
internal sealed class NotifyListingModeration(INotificationService notifications)
    : IPostCommitHandler<ListingWithdrawn>, IPostCommitHandler<ListingRestored>
{
    public Task Handle(ListingWithdrawn e, CancellationToken ct) =>
        notifications.PushAsync(e.SellerId, NotificationType.Moderation, "Annonce retirée",
            Loc.T("« {0} » n'est plus en ligne. Motif : {1}", e.Title, e.Reason), "/marketplace/mes-annonces");

    public Task Handle(ListingRestored e, CancellationToken ct) =>
        notifications.PushAsync(e.SellerId, NotificationType.Moderation, "Annonce remise en ligne",
            Loc.T("« {0} » est de nouveau visible.", e.Title), "/marketplace/mes-annonces");
}
