namespace YedPro.Application.Messaging.EventHandlers;

/// <summary>
/// Nouveau message : diffusé en direct aux membres de la conversation (CDC §4.6), puis notifié au destinataire
/// (CDC §4.9) ; la notification push est titrée du nom de l'expéditeur et regroupée par conversation.
/// </summary>
internal sealed class NotifyMessageSent(IRealtimeNotifier realtime, INotificationService notifications, IUserDirectory users)
    : IPostCommitHandler<MessageSent>
{
    public async Task Handle(MessageSent e, CancellationToken ct)
    {
        await realtime.SendToConversationAsync(e.ConversationId, "ReceiveMessage", [MessageMapper.ToDto(e)], ct);

        var senderName = await users.GetFullNameAsync(e.SenderId, ct) ?? string.Empty;
        await notifications.PushAsync(e.RecipientId, NotificationType.Message, MessagingTexts.NewMessageTitle,
            MessagingTexts.NewMessageBody(senderName, e.Content.Kind), MessagingTexts.ConversationLink(e.ConversationId),
            MessagingTexts.NewMessagePush(e.ConversationId, senderName, e.Content));
    }
}

/// <summary>Messages lus : « Vu » affiché en direct chez l'autre participant.</summary>
internal sealed class NotifyConversationRead(IRealtimeNotifier realtime) : IPostCommitHandler<ConversationRead>
{
    public Task Handle(ConversationRead e, CancellationToken ct) =>
        realtime.SendToConversationAsync(e.ConversationId, "MessagesRead", [e.ConversationId, e.ReaderId, e.OccurredAt], ct);
}

/// <summary>Appel tracé : bulle diffusée dans la conversation ; appel manqué notifié à l'appelé.</summary>
internal sealed class NotifyCallLogged(IRealtimeNotifier realtime, INotificationService notifications, IUserDirectory users)
    : IPostCommitHandler<CallLogged>
{
    public async Task Handle(CallLogged e, CancellationToken ct)
    {
        await realtime.SendToConversationAsync(e.ConversationId, "ReceiveMessage", [MessageMapper.ToDto(e)], ct);
        if (!e.Call.IsMissed || !e.NotifyMissed) return;

        var callerName = await users.GetFullNameAsync(e.CallerId, ct);
        await notifications.PushAsync(e.CalleeId, NotificationType.Message, MessagingTexts.MissedCallTitle,
            MessagingTexts.MissedCallBody(callerName, e.Call.Kind), MessagingTexts.ConversationLink(e.ConversationId),
            MessagingTexts.MissedCallPush(e.ConversationId));
    }
}
