namespace YedPro.Application.Messaging;

/// <summary>Textes et options des notifications de la messagerie (gabarits français = clés de traduction).</summary>
public static class MessagingTexts
{
    public const string NewMessageTitle = "Nouveau message";
    public const string MissedCallTitle = "Appel manqué";

    public static string ConversationLink(Guid conversationId) => $"/messages/{conversationId}";

    /// <summary>Cloche : « Asma Daoud vous a envoyé un message vocal. »</summary>
    public static LocText NewMessageBody(string senderName, MessageKind kind) => kind switch
    {
        MessageKind.Text => Loc.T("{0} vous a écrit.", senderName),
        MessageKind.VoiceNote => Loc.T("{0} vous a envoyé un message vocal.", senderName),
        MessageKind.Video => Loc.T("{0} vous a envoyé une vidéo.", senderName),
        MessageKind.Location => Loc.T("{0} a partagé sa position.", senderName),
        MessageKind.SharedPost => Loc.T("{0} vous a envoyé une publication.", senderName),
        _ => Loc.T("{0} vous a envoyé une photo.", senderName)
    };

    /// <summary>
    /// Notification système façon messagerie : « Asma Daoud » / texte du message, regroupée par conversation.
    /// </summary>
    public static PushOptions NewMessagePush(Guid conversationId, string senderName, MessageContent content)
    {
        LocText body = content.Kind switch
        {
            MessageKind.Text => new LocText(content.Body),
            MessageKind.VoiceNote => "Message vocal",
            MessageKind.Video => "Vidéo",
            MessageKind.Location => "Position partagée",
            MessageKind.SharedPost => "Publication",
            MessageKind.JobRequest => "Demande de travaux",
            MessageKind.Listing => "Annonce",
            _ => "Photo"
        };
        return new PushOptions(Title: new LocText(senderName), Body: body, Tag: $"msg-{conversationId}",
            Type: "message", Urgency: "high");
    }

    /// <summary>« Asma Daoud a essayé de vous joindre (appel vidéo). »</summary>
    public static LocText MissedCallBody(string? callerName, string kind) =>
        Loc.T("{0} a essayé de vous joindre ({1}).", callerName ?? (object)Loc.T("Quelqu'un"),
            Loc.T(kind == CallLog.Video ? "appel vidéo" : "appel vocal"));

    /// <summary>Même tag que la sonnerie push : la notification « appel manqué » la remplace.</summary>
    public static PushOptions MissedCallPush(Guid conversationId) =>
        new(Tag: $"call-{conversationId}", Urgency: "high");
}
