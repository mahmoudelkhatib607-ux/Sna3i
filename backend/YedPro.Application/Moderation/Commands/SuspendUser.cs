namespace YedPro.Application.Moderation.Commands;

/// <summary>L'administrateur suspend directement un compte (verrouillage sans date de fin).</summary>
public sealed record SuspendUserCommand(Guid UserId) : ICommand;

internal sealed class SuspendUserHandler(IAccountSuspension accounts) : ICommandHandler<SuspendUserCommand>
{
    public async Task<Result<Unit>> Handle(SuspendUserCommand cmd, CancellationToken ct)
    {
        if (!await accounts.ExistsAsync(cmd.UserId, ct)) return Error.NotFound();
        await accounts.SuspendAsync(cmd.UserId, ct);
        return Unit.Value;
    }
}
