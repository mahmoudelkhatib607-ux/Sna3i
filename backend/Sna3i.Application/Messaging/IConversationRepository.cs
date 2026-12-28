namespace Sna3i.Application.Messaging;

public interface IConversationRepository
{
    Task<Conversation?> GetAsync(Guid id, CancellationToken ct = default);
}
