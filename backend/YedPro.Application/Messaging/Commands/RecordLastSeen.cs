namespace YedPro.Application.Messaging.Commands;

/// <summary>L'utilisateur vient de passer hors ligne : sa dernière activité est enregistrée (et renvoyée).</summary>
public sealed record RecordLastSeenCommand(Guid UserId) : ICommand<DateTime>;

internal sealed class RecordLastSeenHandler(IPresenceStore presence, TimeProvider clock)
    : ICommandHandler<RecordLastSeenCommand, DateTime>
{
    public async Task<Result<DateTime>> Handle(RecordLastSeenCommand cmd, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        await presence.RecordLastSeenAsync(cmd.UserId, now, ct);
        return now;
    }
}
