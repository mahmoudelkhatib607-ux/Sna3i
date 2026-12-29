using Microsoft.AspNetCore.SignalR;

namespace YedPro.Api.Realtime;

/// <summary>
/// Adaptateur SignalR du port <see cref="IRealtimeNotifier"/> : un groupe par utilisateur sur le hub
/// des notifications, un groupe « conv:{id} » par conversation ouverte sur le hub du chat.
/// </summary>
public sealed class SignalRRealtimeNotifier(IHubContext<NotificationHub> notifications, IHubContext<ChatHub> chat)
    : IRealtimeNotifier
{
    public Task SendToUserAsync(Guid userId, string method, object payload, CancellationToken ct = default) =>
        notifications.Clients.Group(userId.ToString()).SendAsync(method, payload, ct);

    public Task SendToConversationAsync(Guid conversationId, string method, object?[] args, CancellationToken ct = default) =>
        chat.Clients.Group($"conv:{conversationId}").SendCoreAsync(method, args, ct);
}
