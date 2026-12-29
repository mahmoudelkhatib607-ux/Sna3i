using System.Globalization;

namespace YedPro.Application.Quotes.EventHandlers;

/// <summary>Devis nouveau ou modifié : affiché en direct dans la conversation et notifié au client.</summary>
internal sealed class NotifyQuoteSent(IQuoteRepository quotes, IRealtimeNotifier realtime,
    INotificationService notifications, TimeProvider clock) : IPostCommitHandler<QuoteCreated>, IPostCommitHandler<QuoteRevised>
{
    public Task Handle(QuoteCreated e, CancellationToken ct) => Notify(e.QuoteId, e.ClientId, "Nouveau devis", ct);
    public Task Handle(QuoteRevised e, CancellationToken ct) => Notify(e.QuoteId, e.ClientId, "Devis modifié", ct);

    private async Task Notify(Guid quoteId, Guid clientId, string heading, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(quoteId, ct);
        if (quote is null) return;

        await realtime.SendToConversationAsync(quote.ConversationId, "ReceiveQuote",
            [QuoteMapper.ToDto(quote, clock.GetUtcNow().UtcDateTime)], ct);
        await notifications.PushAsync(clientId, NotificationType.Quote, heading,
            Loc.T("{0} — {1} DT", quote.Title, quote.Total.ToString("0.##", CultureInfo.InvariantCulture)),
            QuoteLinks.Conversation(quote.ConversationId));
    }
}

/// <summary>Devis annulé par l'artisan : statut mis à jour en direct, client notifié.</summary>
internal sealed class NotifyQuoteCancelled(IRealtimeNotifier realtime, INotificationService notifications, IUserDirectory users)
    : IPostCommitHandler<QuoteCancelled>
{
    public async Task Handle(QuoteCancelled e, CancellationToken ct)
    {
        await realtime.SendToConversationAsync(e.ConversationId, "QuoteUpdated", [e.QuoteId, QuoteStatus.Cancelled], ct);
        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        await notifications.PushAsync(e.ClientId, NotificationType.Quote, "Devis annulé",
            Loc.T("{0} — {1}", artisanName, e.Title), QuoteLinks.Conversation(e.ConversationId));
    }
}

/// <summary>Réponse du client : statut mis à jour en direct, artisan notifié.</summary>
internal sealed class NotifyQuoteAnswered(IRealtimeNotifier realtime, INotificationService notifications, IUserDirectory users)
    : IPostCommitHandler<QuoteAccepted>, IPostCommitHandler<QuoteRejected>
{
    public Task Handle(QuoteAccepted e, CancellationToken ct) =>
        Notify(e.QuoteId, e.ConversationId, e.ArtisanId, e.ClientId, e.Title, QuoteStatus.Accepted, "Devis accepté ✅", ct);

    public Task Handle(QuoteRejected e, CancellationToken ct) =>
        Notify(e.QuoteId, e.ConversationId, e.ArtisanId, e.ClientId, e.Title, QuoteStatus.Rejected, "Devis refusé", ct);

    private async Task Notify(Guid quoteId, Guid conversationId, Guid artisanId, Guid clientId, string title,
        QuoteStatus status, string heading, CancellationToken ct)
    {
        await realtime.SendToConversationAsync(conversationId, "QuoteUpdated", [quoteId, status], ct);
        var clientName = await users.GetFullNameAsync(clientId, ct);
        await notifications.PushAsync(artisanId, NotificationType.Quote, heading,
            Loc.T("{0} — {1}", clientName, title), QuoteLinks.Conversation(conversationId));
    }
}

/// <summary>Avancement des travaux : statut en direct, client notifié (invité à donner son avis à la fin).</summary>
internal sealed class NotifyQuoteProgress(IRealtimeNotifier realtime, INotificationService notifications,
    IUserDirectory users, IReviewRepository reviews)
    : IPostCommitHandler<QuoteWorkStarted>, IPostCommitHandler<QuoteCompleted>
{
    public async Task Handle(QuoteWorkStarted e, CancellationToken ct)
    {
        await realtime.SendToConversationAsync(e.ConversationId, "QuoteUpdated", [e.QuoteId, QuoteStatus.InProgress], ct);
        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        await notifications.PushAsync(e.ClientId, NotificationType.Quote, "Travaux commencés 🔨",
            Loc.T("{0} a démarré : {1}", artisanName, e.Title), QuoteLinks.Conversation(e.ConversationId));
    }

    public async Task Handle(QuoteCompleted e, CancellationToken ct)
    {
        await realtime.SendToConversationAsync(e.ConversationId, "QuoteUpdated", [e.QuoteId, QuoteStatus.Completed], ct);
        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        var reviewed = await reviews.ExistsAsync(e.ArtisanId, e.ClientId, ct);
        await notifications.PushAsync(e.ClientId, NotificationType.Review, "Travaux terminés ✅",
            reviewed
                ? Loc.T("{0} a terminé : {1}", artisanName, e.Title)
                : Loc.T("{0} a terminé « {1} ». Donnez votre avis !", artisanName, e.Title),
            reviewed ? QuoteLinks.Conversation(e.ConversationId) : $"/artisans/{e.ArtisanId}?avis=1");
    }
}

internal static class QuoteLinks
{
    public static string Conversation(Guid conversationId) => $"/messages/{conversationId}";
}
