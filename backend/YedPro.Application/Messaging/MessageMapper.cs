namespace YedPro.Application.Messaging;

public static class MessageMapper
{
    public static MessageDto ToDto(Message m) =>
        new(m.Id, m.ConversationId, m.SenderId, m.Body, m.SentAt, m.ReadAt, m.AttachmentUrl, m.AttachmentType);

    /// <summary>Message tout juste envoyé (non lu), tel que diffusé dans la conversation.</summary>
    public static MessageDto ToDto(MessageSent e) =>
        new(e.MessageId, e.ConversationId, e.SenderId, e.Content.Body, e.OccurredAt, null,
            e.Content.AttachmentUrl, e.Content.AttachmentType);

    /// <summary>Bulle d'appel tout juste tracée, telle que diffusée dans la conversation.</summary>
    public static MessageDto ToDto(CallLogged e) =>
        new(e.MessageId, e.ConversationId, e.CallerId, e.Call.Body, e.OccurredAt, null,
            e.Call.AttachmentUrl, AttachmentTypes.Call);
}
