using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetAdminUsersHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetAdminUsersQuery, AdminUsersPageDto>
{
    private const int MaxTake = 100;

    public async Task<Result<AdminUsersPageDto>> Handle(GetAdminUsersQuery query, CancellationToken ct)
    {
        var suspensionLimit = ApplicationUser.SuspensionThreshold(clock.GetUtcNow());
        var users = db.Users.AsNoTracking();
        var text = query.Text?.Trim();
        if (!string.IsNullOrEmpty(text))
            users = users.Where(u => u.FullName.Contains(text) || u.Email!.Contains(text) || u.PhoneNumber!.Contains(text));
        if (query.SuspendedOnly) users = users.Where(u => u.LockoutEnd >= suspensionLimit);
        if (!string.IsNullOrEmpty(query.Role))
            users = users.Where(u => db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == query.Role)));

        var total = await users.CountAsync(ct);
        var page = await users.OrderByDescending(u => u.CreatedAt).ThenBy(u => u.Id)
            .Skip(Math.Max(0, query.Skip)).Take(Math.Clamp(query.Take, 1, MaxTake))
            .Select(u => new
            {
                u.Id, u.FullName, u.Email, u.PhoneNumber, u.AvatarUrl, City = u.City != null ? u.City.Name : null,
                u.CreatedAt, u.LastSeenAt, Suspended = u.LockoutEnd >= suspensionLimit
            }).ToListAsync(ct);

        var ids = page.Select(u => u.Id).ToList();
        var roles = (await db.UserRoles.Where(ur => ids.Contains(ur.UserId))
            .Join(db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, r.Name }).ToListAsync(ct)).ToLookup(r => r.UserId, r => r.Name!);
        var suspensions = (await db.Suspensions.AsNoTracking().Where(s => ids.Contains(s.UserId) && s.LiftedAt == null)
            .Select(s => new { s.UserId, s.Reason, s.SuspendedAt, By = s.SuspendedBy.FullName }).ToListAsync(ct))
            .GroupBy(s => s.UserId).ToDictionary(g => g.Key, g => g.MaxBy(s => s.SuspendedAt)!);

        return new AdminUsersPageDto(total, page.Select(u =>
        {
            var s = u.Suspended ? suspensions.GetValueOrDefault(u.Id) : null;
            return new AdminUserDto(u.Id, u.FullName, u.Email, u.PhoneNumber, u.AvatarUrl, u.City,
                roles[u.Id].Order().ToArray(), u.CreatedAt, u.LastSeenAt, u.Suspended, s?.SuspendedAt, s?.Reason, s?.By);
        }).ToList());
    }
}
