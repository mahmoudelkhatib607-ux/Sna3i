using System.Linq.Expressions;

namespace YedPro.Domain.Messaging;

/// <summary>
/// Message temps réel dans une conversation (accusé de lecture via ReadAt). Créé par la conversation
/// (<see cref="Conversation.PostMessage"/>, <see cref="Conversation.LogCall"/>, <see cref="Conversation.AnswerJobRequest"/>).
/// </summary>
public sealed class Message
{
    private Message() { } // EF Core

    public Guid Id { get; private set; } = Guid.NewGuid();
    public Guid ConversationId { get; private set; }
    public Conversation Conversation { get; private set; } = null!;

    public Guid SenderId { get; private set; }
    public ApplicationUser Sender { get; private set; } = null!;

    public string Body { get; private set; } = string.Empty;
    /// <summary>URL d'une pièce jointe (optionnelle).</summary>
    public string? AttachmentUrl { get; private set; }
    /// <summary>Type de pièce jointe (<see cref="AttachmentTypes"/>) : image, audio, vidéo, position, publication…</summary>
    public string? AttachmentType { get; private set; }
    public DateTime SentAt { get; private set; }
    public DateTime? ReadAt { get; private set; }

    internal static Message Create(Guid conversationId, Guid senderId, string body, string? attachmentUrl,
        string? attachmentType, DateTime sentAtUtc) => new()
    {
        ConversationId = conversationId,
        SenderId = senderId,
        Body = body,
        AttachmentUrl = attachmentUrl,
        AttachmentType = attachmentType,
        SentAt = sentAtUtc
    };

    /// <summary>
    /// Messages reçus par <paramref name="readerId"/> dans la conversation et pas encore lus : ceux qui passent
    /// « lus » quand il ouvre la conversation (critère traduit en SQL pour une mise à jour groupée).
    /// </summary>
    public static Expression<Func<Message, bool>> ReceivedUnreadBy(Guid conversationId, Guid readerId) =>
        m => m.ConversationId == conversationId && m.SenderId != readerId && m.ReadAt == null;
}
