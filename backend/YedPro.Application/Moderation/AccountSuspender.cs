namespace YedPro.Application.Moderation;

/// <summary>Suspend un compte et en garde la trace : seul chemin, depuis la liste des comptes ou un signalement.</summary>
internal static class AccountSuspender
{
    public static async Task<Result> SuspendAsync(IAccountSuspension accounts, ISuspensionRepository history, IAdminJournal journal,
        Guid userId, Guid adminId, string? reason, DateTime nowUtc, CancellationToken ct)
    {
        if (!await accounts.ExistsAsync(userId, ct)) return Error.NotFound();

        var decision = Suspension.Decide(userId, await accounts.IsAdministratorAsync(userId, ct), adminId, reason, nowUtc);
        if (decision.IsFailure) return decision.Error;
        if (await accounts.IsSuspendedAsync(userId, ct)) return Result.Success();

        history.Add(decision.Value);
        await journal.WriteAsync(adminId, AdminActionKind.UserSuspended, userId, null, decision.Value.Reason, ct);
        await accounts.SuspendAsync(userId, ct);
        return Result.Success();
    }
}
