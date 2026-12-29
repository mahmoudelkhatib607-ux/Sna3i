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

        await conversations.MarkReceivedAsReadAsync(conversation.Id, cmd.ReaderId, clock.GetUtcNow().UtcDateTime, ct);
        return Unit.Value;
    }
}
