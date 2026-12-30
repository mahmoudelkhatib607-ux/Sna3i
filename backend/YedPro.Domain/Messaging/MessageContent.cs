namespace YedPro.Domain.Messaging;

/// <summary>Nature d'un message, pour les aperçus et les notifications (« X vous a envoyé un message vocal »).</summary>
public enum MessageKind
{
    Text,
    VoiceNote,
    Video,
    Location,
    SharedPost,
    JobRequest,
    Listing,
    /// <summary>Pièce jointe sans type particulier (image, ou type inconnu).</summary>
    Photo
}

/// <summary>
/// Contenu d'un message tel que saisi : texte (gardé tel quel, sans retouche) et pièce jointe éventuelle.
/// Les règles d'envoi (message vide, types interdits…) sont appliquées par <see cref="Conversation.PostMessage"/>.
/// </summary>
public sealed record MessageContent
{
    private MessageContent(string body, string? attachmentUrl, string? attachmentType)
    {
        Body = body;
        AttachmentUrl = attachmentUrl;
        AttachmentType = attachmentType;
    }

    public string Body { get; }
    public string? AttachmentUrl { get; }
    public string? AttachmentType { get; }

    public static MessageContent Of(string? body, string? attachmentUrl, string? attachmentType) =>
        new(body ?? string.Empty, attachmentUrl, attachmentType);

    /// <summary>Ni texte ni pièce jointe.</summary>
    public bool IsEmpty => string.IsNullOrWhiteSpace(Body) && string.IsNullOrWhiteSpace(AttachmentUrl);

    public bool HasText => !string.IsNullOrWhiteSpace(Body);

    /// <summary>Carte (demande de travaux, annonce) que seule l'application dépose dans une discussion.</summary>
    public bool IsReservedCard => AttachmentType is AttachmentTypes.JobRequest or AttachmentTypes.Listing;

    public bool IsSharedPost => AttachmentType == AttachmentTypes.Post;

    /// <summary>Publication partagée : son identifiant, s'il est bien formé (sinon null).</summary>
    public Guid? SharedPostId => IsSharedPost && Guid.TryParse(AttachmentUrl, out var id) ? id : null;

    /// <summary>Le texte prime ; sinon le type de la pièce jointe (photo par défaut).</summary>
    public MessageKind Kind => HasText
        ? MessageKind.Text
        : AttachmentType switch
        {
            AttachmentTypes.Audio => MessageKind.VoiceNote,
            AttachmentTypes.Video => MessageKind.Video,
            AttachmentTypes.Location => MessageKind.Location,
            AttachmentTypes.Post => MessageKind.SharedPost,
            AttachmentTypes.JobRequest => MessageKind.JobRequest,
            AttachmentTypes.Listing => MessageKind.Listing,
            _ => MessageKind.Photo
        };
}
