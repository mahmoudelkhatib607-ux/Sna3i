namespace YedPro.Application.Common.Abstractions;

/// <summary>Envoi temps réel aux navigateurs connectés (SignalR côté Api).</summary>
public interface IRealtimeNotifier
{
    /// <summary>À tous les appareils connectés d'un utilisateur (cloche des notifications).</summary>
    Task SendToUserAsync(Guid userId, string method, object payload, CancellationToken ct = default);

    /// <summary>Aux participants qui ont ouvert une conversation (messages, devis…).</summary>
    Task SendToConversationAsync(Guid conversationId, string method, object?[] args, CancellationToken ct = default);
}
