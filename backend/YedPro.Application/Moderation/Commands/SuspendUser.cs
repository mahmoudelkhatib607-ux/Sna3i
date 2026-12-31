namespace YedPro.Application.Moderation.Commands;

/// <summary>L'administrateur suspend directement un compte, avec un motif, pour quelques jours ou sans fin.</summary>
public sealed record SuspendUserCommand(Guid AdminId, Guid UserId, string? Reason, int? Days = null) : ICommand;

/// <summary>L'administrateur réactive un compte suspendu. Sans effet si le compte n'est pas suspendu.</summary>
public sealed record ReactivateUserCommand(Guid AdminId, Guid UserId) : ICommand;

internal sealed class SuspendUserHandler(IAccountSuspension accounts, ISuspensionRepository history, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<SuspendUserCommand>
{
    public async Task<Result<Unit>> Handle(SuspendUserCommand cmd, CancellationToken ct)
    {
        var done = await AccountSuspender.SuspendAsync(accounts, history, journal, cmd.UserId, cmd.AdminId, cmd.Reason, cmd.Days,
            clock.GetUtcNow().UtcDateTime, ct);
        return done.IsFailure ? done.Error : Unit.Value;
    }
}

internal sealed class ReactivateUserHandler(IAccountSuspension accounts, ISuspensionRepository history, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<ReactivateUserCommand>
{
    public async Task<Result<Unit>> Handle(ReactivateUserCommand cmd, CancellationToken ct)
    {
        if (!await accounts.ExistsAsync(cmd.UserId, ct)) return Error.NotFound();
        if (!await accounts.IsSuspendedAsync(cmd.UserId, ct)) return Unit.Value;

        (await history.FindActiveAsync(cmd.UserId, ct))?.Lift(cmd.AdminId, clock.GetUtcNow().UtcDateTime);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.UserReactivated, cmd.UserId, null, null, ct);
        await accounts.ReactivateAsync(cmd.UserId, ct);
        return Unit.Value;
    }
}
