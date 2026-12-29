namespace YedPro.Application.Messaging;

/// <summary>
/// Dépôt de l'agrégat Conversation (écriture). Les messages ne sont pas chargés avec la conversation :
/// un message créé par la conversation est ajouté ici.
/// </summary>
public interface IConversationRepository
{
    Task<Conversation?> GetAsync(Guid id, CancellationToken ct = default);

    /// <summary>Conversation de ce client avec cet artisan (paire unique), si elle existe.</summary>
    Task<Conversation?> FindBetweenAsync(Guid clientId, Guid artisanId, CancellationToken ct = default);

    void Add(Conversation conversation);

    void AddMessage(Message message);

    /// <summary>
    /// Accusés de lecture : les messages reçus non lus de la conversation passent « lus » (mise à jour groupée,
    /// exécutée immédiatement). Renvoie leur nombre.
    /// </summary>
    Task<int> MarkReceivedAsReadAsync(Guid conversationId, Guid readerId, DateTime readAtUtc, CancellationToken ct = default);
}
