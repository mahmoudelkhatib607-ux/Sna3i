namespace YedPro.Application.JobRequests.EventHandlers;

/// <summary>Nouvelle demande : les artisans du métier sont notifiés (ceux de la ville, puis du gouvernorat).</summary>
internal sealed class NotifyArtisansOfJobRequest(IJobRequestAudience audience, IJobRequestCatalog catalog,
    INotificationService notifications) : IPostCommitHandler<JobRequestPublished>
{
    public async Task Handle(JobRequestPublished e, CancellationToken ct)
    {
        var targets = await audience.FindArtisansToNotifyAsync(e.ClientId, e.TradeId, e.CityId, ct);
        var trade = await catalog.GetTradeNameAsync(e.TradeId, ct);
        var city = e.CityId is { } cityId ? await catalog.GetCityNameAsync(cityId, ct) : null;
        var body = city is null
            ? Loc.T("{0} : {1}", Loc.T(trade), e.Title)
            : Loc.T("{0} à {1} : {2}", Loc.T(trade), Loc.T(city), e.Title);
        await notifications.PushManyAsync(targets, NotificationType.JobRequest,
            e.IsUrgent ? "Demande urgente ⚡" : "Nouvelle demande de travaux",
            body, JobRequestLinks.Detail(e.JobRequestId));
    }
}

/// <summary>
/// Réponse d'un artisan : la carte de la demande et son message s'affichent en direct dans la conversation,
/// puis le client est notifié.
/// </summary>
internal sealed class NotifyJobRequestAnswered(IJobResponseMessaging messaging, IRealtimeNotifier realtime,
    INotificationService notifications, IUserDirectory users, IJobRequestCatalog catalog) : IPostCommitHandler<JobRequestAnswered>
{
    public async Task Handle(JobRequestAnswered e, CancellationToken ct)
    {
        foreach (var message in await messaging.GetResponseMessagesAsync(e.ConversationId, e.ArtisanId, e.JobRequestId, ct))
            await realtime.SendToConversationAsync(e.ConversationId, "ReceiveMessage", [message], ct);

        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        var trade = await catalog.GetTradeNameAsync(e.TradeId, ct);
        await notifications.PushAsync(e.ClientId, NotificationType.JobRequest, "Réponse à votre demande",
            Loc.T("{0} ({1}) a répondu : {2}", artisanName, Loc.T(trade), e.Title), JobRequestLinks.Conversation(e.ConversationId));
    }
}

internal static class JobRequestLinks
{
    public static string Detail(Guid jobRequestId) => $"/demandes/{jobRequestId}";
    public static string Conversation(Guid conversationId) => $"/messages/{conversationId}";
}
