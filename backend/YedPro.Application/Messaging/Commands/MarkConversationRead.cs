namespace YedPro.Application.Messaging.Commands;

/// <summary>Accusés de lecture : un participant ouvre la conversation, les messages qu'il a reçus passent « lus ».</summary>
public sealed record MarkConversationReadCommand(Guid ReaderId, Guid ConversationId) : ICommand;

internal sealed class MarkConversationReadHandler(IConversationRepository conversations, TimeProvider clock)
    : ICommandHandler<MarkConversationReadCommand>
{
    public async Task<Result<Unit>> Handle(MarkConversationReadCommand cmd, CancellationToken ct)
    {
        var conversation = await conversations.GetAsync(cmd.ConversationId, ct);
        if (conversation is null) return Error.NotFound();
        if (!conversation.HasParticipant(cmd.ReaderId)) return ConversationErrors.NotParticipant;

        var now = clock.GetUtcNow().UtcDateTime;
        var count = await conversations.MarkReceivedAsReadAsync(conversation.Id, cmd.ReaderId, now, ct);
        var marked = conversation.MarkRead(cmd.ReaderId, count, now);
        return marked.IsFailure ? marked.Error : Unit.Value;
    }
}
