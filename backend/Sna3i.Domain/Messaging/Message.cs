namespace Sna3i.Domain.Messaging;

/// <summary>Message temps réel dans une conversation (accusé de lecture via ReadAt).</summary>
public class Message
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ConversationId { get; set; }
    public Conversation Conversation { get; set; } = null!;

    public Guid SenderId { get; set; }
    public ApplicationUser Sender { get; set; } = null!;

    public string Body { get; set; } = string.Empty;
    /// <summary>URL d'une pièce jointe (optionnelle).</summary>
    public string? AttachmentUrl { get; set; }
    /// <summary>Type de pièce jointe : "image", "video" ou "audio".</summary>
    public string? AttachmentType { get; set; }
    public DateTime SentAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReadAt { get; set; }
}
