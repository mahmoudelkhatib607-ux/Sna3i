namespace YedPro.Application.Messaging.Commands;

/// <summary>
/// Un appel est terminé : il est tracé dans la conversation (bulle « Appel vocal · 2:35 » ou « … manqué »).
/// Sans heure de décroché, l'appel est manqué et l'appelé en est notifié, sauf s'il l'a refusé lui-même
/// (<paramref name="NotifyMissed"/> faux).
/// </summary>
public sealed record LogCallCommand(Guid ConversationId, Guid CallerId, string Kind, DateTime? AcceptedAtUtc,
    bool NotifyMissed = true) : ICommand;

internal sealed class LogCallHandler(IConversationRepository conversations, TimeProvider clock)
    : ICommandHandler<LogCallCommand>
{
    public async Task<Result<Unit>> Handle(LogCallCommand cmd, CancellationToken ct)
    {
        var conversation = await conversations.GetAsync(cmd.ConversationId, ct);
        if (conversation is null) return Error.NotFound();

        var now = clock.GetUtcNow().UtcDateTime;
        var call = cmd.AcceptedAtUtc is { } acceptedAt
            ? CallLog.Answered(cmd.Kind, acceptedAt, now)
            : CallLog.Missed(cmd.Kind);
        conversations.AddMessage(conversation.LogCall(cmd.CallerId, call, cmd.NotifyMissed, now));
        return Unit.Value;
    }
}
