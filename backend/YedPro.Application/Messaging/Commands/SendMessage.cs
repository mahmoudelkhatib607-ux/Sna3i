namespace YedPro.Application.Messaging.Commands;

/// <summary>
/// Un participant envoie un message : texte, photo, vocal, vidéo, position ou publication partagée
/// (AttachmentUrl = identifiant de la publication). Diffusé en direct et notifié au destinataire.
/// </summary>
public sealed record SendMessageCommand(Guid SenderId, Guid ConversationId, string? Body, string? AttachmentUrl,
    string? AttachmentType) : ICommand<MessageDto>;

internal sealed class SendMessageHandler(
    IConversationRepository conversations,
    IBlockingRules blocking,
    IMessagingLookups lookups,
    IUploadedMedia media,
    TimeProvider clock) : ICommandHandler<SendMessageCommand, MessageDto>
{
    public async Task<Result<MessageDto>> Handle(SendMessageCommand cmd, CancellationToken ct)
    {
        var conversation = await conversations.GetAsync(cmd.ConversationId, ct);
        if (conversation is null) return Error.NotFound();

        // Faits extérieurs à la conversation ; l'agrégat applique ensuite les règles dans leur ordre.
        var content = MessageContent.Of(cmd.Body, cmd.AttachmentUrl, string.IsNullOrEmpty(cmd.AttachmentType) ? null : cmd.AttachmentType);
        var upload = content.IsMedia ? media.Canonical(content.AttachmentUrl) : null;
        if (upload is not null) content = MessageContent.Of(content.Body, upload, content.AttachmentType);
        var blocked = conversation.OtherParticipantOf(cmd.SenderId) is { } recipientId
                      && await blocking.IsBlockedEitherWayAsync(cmd.SenderId, recipientId, ct);
        var sharedPostExists = content.SharedPostId is { } postId && await lookups.PostExistsAsync(postId, ct);

        var posted = conversation.PostMessage(cmd.SenderId, content, blockedEitherWay: blocked,
            sharedPostExists: sharedPostExists, clock.GetUtcNow().UtcDateTime, mediaUploaded: upload is not null);
        if (posted.IsFailure) return posted.Error;

        conversations.AddMessage(posted.Value);
        return MessageMapper.ToDto(posted.Value);
    }
}
