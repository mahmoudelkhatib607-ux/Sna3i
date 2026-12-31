namespace YedPro.Application.Moderation.Commands;

/// <summary>Donne accès à l'administration à un compte existant : modérateur ou administrateur.</summary>
public sealed record AddStaffCommand(Guid AdminId, string Email, string Role) : ICommand;

/// <summary>Retire l'accès à l'administration ; le compte reste un compte normal.</summary>
public sealed record RemoveStaffCommand(Guid AdminId, Guid UserId) : ICommand;

/// <summary>Rôles de l'équipe (chaque changement est enregistré aussitôt par Identity).</summary>
public interface IStaffAccounts
{
    Task<Guid?> FindByEmailAsync(string email);

    /// <summary>Admin, Moderator, ou null pour un compte normal.</summary>
    Task<string?> RoleOfAsync(Guid userId);

    /// <summary>Donne ce seul rôle d'équipe (null : aucun). Vaut dès la requête suivante de la personne.</summary>
    Task SetRoleAsync(Guid userId, string? role);

    /// <summary>Toute l'équipe, pour la prévenir.</summary>
    Task<IReadOnlyList<Guid>> AllAsync(CancellationToken ct = default);
}

internal static class StaffErrors
{
    public static readonly Error NoAccount = Error.NotFound("Aucun compte n'utilise cet e-mail.");
    public static readonly Error UnknownRole = Error.Validation("Rôle inconnu.");
    public static readonly Error NotYourself = Error.Validation("Vous ne pouvez pas changer votre propre accès.");
}

internal sealed class ManageStaffHandler(IStaffAccounts staff, IAccountSuspension accounts, IAdminJournal journal, INotificationService notifications)
    : ICommandHandler<AddStaffCommand>, ICommandHandler<RemoveStaffCommand>
{
    public async Task<Result<Unit>> Handle(AddStaffCommand cmd, CancellationToken ct)
    {
        if (cmd.Role is not (Roles.Admin or Roles.Moderator)) return StaffErrors.UnknownRole;
        if (await staff.FindByEmailAsync(cmd.Email.Trim()) is not { } userId) return StaffErrors.NoAccount;
        if (userId == cmd.AdminId) return StaffErrors.NotYourself;
        if (await accounts.IsSuspendedAsync(userId, ct)) return AccountErrors.Suspended;
        if (await staff.RoleOfAsync(userId) == cmd.Role) return Unit.Value;

        await journal.WriteAsync(cmd.AdminId, AdminActionKind.StaffAdded, userId, cmd.Role == Roles.Admin ? "Administrateur" : "Modérateur", null, ct);
        await staff.SetRoleAsync(userId, cmd.Role);
        await notifications.PushAsync(userId, NotificationType.Moderation, "Vous avez accès à l'administration de YedPro",
            cmd.Role == Roles.Admin ? "Vous êtes administrateur." : "Vous êtes modérateur.", "/admin");
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(RemoveStaffCommand cmd, CancellationToken ct)
    {
        if (cmd.UserId == cmd.AdminId) return StaffErrors.NotYourself;
        if (await staff.RoleOfAsync(cmd.UserId) is null) return Error.NotFound();
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.StaffRemoved, cmd.UserId, null, null, ct);
        await staff.SetRoleAsync(cmd.UserId, null);
        return Unit.Value;
    }
}
