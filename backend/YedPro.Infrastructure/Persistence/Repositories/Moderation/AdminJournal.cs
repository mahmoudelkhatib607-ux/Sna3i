using YedPro.Application.Moderation;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

internal sealed class AdminJournal(AppDbContext db, IUserDirectory users, TimeProvider clock) : IAdminJournal
{
    public async Task WriteAsync(Guid adminId, AdminActionKind kind, Guid? userId, string? subject, string? reason, CancellationToken ct = default)
    {
        var name = userId is { } id ? await users.GetFullNameAsync(id, ct) : null;
        Add(AdminAction.Record(adminId, kind, userId, name, subject, reason, clock.GetUtcNow().UtcDateTime));
    }

    public void Add(AdminAction action) => db.AdminActions.Add(action);
}
