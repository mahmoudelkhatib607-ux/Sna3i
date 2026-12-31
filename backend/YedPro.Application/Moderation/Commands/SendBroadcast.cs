namespace YedPro.Application.Moderation.Commands;

/// <summary>Écrit à tous les utilisateurs, ou à une partie ; renvoie le nombre de personnes visées.</summary>
public sealed record SendBroadcastCommand(Guid AdminId, string? Title, string? Body, string? TitleAr, string? BodyAr,
    BroadcastAudience Audience) : ICommand<AudienceDto>;

public interface IBroadcasts
{
    void Add(Broadcast broadcast);

    /// <summary>Comptes visés : ni suspendus, ni l'expéditeur lui-même.</summary>
    Task<int> CountAsync(BroadcastAudience audience, Guid senderId, CancellationToken ct = default);

    /// <summary>Remet le message à chacun, dans sa langue : cloche, temps réel et push.</summary>
    Task DeliverAsync(Guid broadcastId, CancellationToken ct = default);
}

internal sealed class SendBroadcastHandler(IBroadcasts broadcasts, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<SendBroadcastCommand, AudienceDto>
{
    public async Task<Result<AudienceDto>> Handle(SendBroadcastCommand cmd, CancellationToken ct)
    {
        var recipients = await broadcasts.CountAsync(cmd.Audience, cmd.AdminId, ct);
        var broadcast = Broadcast.Send(cmd.AdminId, cmd.Title, cmd.Body, cmd.TitleAr, cmd.BodyAr, cmd.Audience, recipients,
            clock.GetUtcNow().UtcDateTime);
        if (broadcast.IsFailure) return broadcast.Error;

        broadcasts.Add(broadcast.Value);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.BroadcastSent, null, broadcast.Value.Title, null, ct);
        return new AudienceDto(recipients);
    }
}

internal sealed class DeliverBroadcast(IBroadcasts broadcasts) : IPostCommitHandler<BroadcastSent>
{
    public Task Handle(BroadcastSent e, CancellationToken ct) => broadcasts.DeliverAsync(e.BroadcastId, ct);
}
