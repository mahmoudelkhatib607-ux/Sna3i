using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class ConversationRepository(AppDbContext db) : IConversationRepository
{
    public async Task<Conversation?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.Conversations.FindAsync([id], ct);

    public Task<Conversation?> FindBetweenAsync(Guid clientId, Guid artisanId, CancellationToken ct = default) =>
        db.Conversations.FirstOrDefaultAsync(c => c.ClientId == clientId && c.ArtisanId == artisanId, ct);

    public void Add(Conversation conversation) => db.Conversations.Add(conversation);

    /// <summary>
    /// Ajout explicite : un message neuf (clé déjà générée) trouvé seulement par la navigation de la conversation
    /// serait pris pour une mise à jour par EF Core.
    /// </summary>
    public void AddMessage(Message message) => db.Messages.Add(message);

    public Task<int> MarkReceivedAsReadAsync(Guid conversationId, Guid readerId, DateTime readAtUtc, CancellationToken ct = default) =>
        db.Messages
            .Where(Message.ReceivedUnreadBy(conversationId, readerId))
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ReadAt, readAtUtc), ct);
}

/// <summary>Présence : dernière activité de l'utilisateur (« Actif il y a 5 min »).</summary>
internal sealed class PresenceStore(AppDbContext db) : IPresenceStore
{
    public Task RecordLastSeenAsync(Guid userId, DateTime atUtc, CancellationToken ct = default) =>
        db.Users.Where(u => u.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(u => u.LastSeenAt, atUtc), ct);
}
