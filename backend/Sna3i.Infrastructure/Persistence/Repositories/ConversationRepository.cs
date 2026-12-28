namespace Sna3i.Infrastructure.Persistence.Repositories;

internal sealed class ConversationRepository(AppDbContext db) : IConversationRepository
{
    public async Task<Conversation?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.Conversations.FindAsync([id], ct);
}
