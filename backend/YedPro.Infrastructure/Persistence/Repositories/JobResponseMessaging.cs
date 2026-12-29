using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

/// <summary>
/// Adaptateur du port <see cref="IJobResponseMessaging"/> : la conversation (contexte Messagerie) crée elle-même
/// la carte de la demande et le message de l'artisan.
/// </summary>
internal sealed class JobResponseMessaging(AppDbContext db) : IJobResponseMessaging
{
    public async Task<Guid> PostResponseAsync(Guid clientId, Guid artisanId, Guid jobRequestId, string message,
        DateTime nowUtc, CancellationToken ct = default)
    {
        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.ClientId == clientId && c.ArtisanId == artisanId, ct);
        if (conversation is null)
        {
            conversation = Conversation.Open(clientId, artisanId, nowUtc).Value; // jamais soi-même : vérifié par la demande
            db.Conversations.Add(conversation);
        }

        var (card, text) = conversation.AnswerJobRequest(jobRequestId, message, nowUtc);
        db.Messages.AddRange(card, text);
        return conversation.Id;
    }

    public async Task<IReadOnlyList<MessageDto>> GetResponseMessagesAsync(Guid conversationId, Guid artisanId, Guid jobRequestId,
        CancellationToken ct = default)
    {
        // Une seule carte par demande et par artisan (une réponse chacun) ; le message suit la carte.
        var jobId = jobRequestId.ToString();
        var card = await db.Messages.AsNoTracking()
            .Where(m => m.ConversationId == conversationId && m.SenderId == artisanId
                        && m.AttachmentType == AttachmentTypes.JobRequest && m.AttachmentUrl == jobId)
            .OrderByDescending(m => m.SentAt)
            .Select(m => new MessageDto(m.Id, m.ConversationId, m.SenderId, m.Body, m.SentAt, null, m.AttachmentUrl, m.AttachmentType))
            .FirstOrDefaultAsync(ct);
        if (card is null) return [];

        var text = await db.Messages.AsNoTracking()
            .Where(m => m.ConversationId == conversationId && m.SenderId == artisanId && m.SentAt > card.SentAt)
            .OrderBy(m => m.SentAt)
            .Select(m => new MessageDto(m.Id, m.ConversationId, m.SenderId, m.Body, m.SentAt, null, m.AttachmentUrl, m.AttachmentType))
            .FirstOrDefaultAsync(ct);
        return text is null ? [card] : [card, text];
    }
}
