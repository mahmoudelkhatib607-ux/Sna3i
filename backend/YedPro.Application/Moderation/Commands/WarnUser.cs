namespace YedPro.Application.Moderation.Commands;

/// <summary>L'administrateur avertit un utilisateur : le motif lui est envoyé en notification et gardé dans l'historique.</summary>
public sealed record WarnUserCommand(Guid AdminId, Guid UserId, string? Reason) : ICommand;

internal sealed class WarnUserHandler(IAccountSuspension accounts, IUserDirectory users, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<WarnUserCommand>
{
    public async Task<Result<Unit>> Handle(WarnUserCommand cmd, CancellationToken ct)
    {
        if (!await accounts.ExistsAsync(cmd.UserId, ct)) return Error.NotFound();

        var warning = AdminAction.Warn(cmd.AdminId, cmd.UserId, await users.GetFullNameAsync(cmd.UserId, ct),
            await accounts.IsAdministratorAsync(cmd.UserId, ct), cmd.Reason, clock.GetUtcNow().UtcDateTime);
        if (warning.IsFailure) return warning.Error;

        journal.Add(warning.Value);
        return Unit.Value;
    }
}

/// <summary>La personne avertie reçoit le motif (cloche, temps réel, push).</summary>
internal sealed class NotifyUserWarned(INotificationService notifications) : IPostCommitHandler<UserWarned>
{
    public Task Handle(UserWarned e, CancellationToken ct) =>
        notifications.PushAsync(e.UserId, NotificationType.Moderation, "Avertissement de YedPro", e.Reason, "/notifications");
}
