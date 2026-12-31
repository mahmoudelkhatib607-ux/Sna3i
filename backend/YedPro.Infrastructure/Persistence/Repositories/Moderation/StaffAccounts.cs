using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Commands;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

internal sealed class StaffAccounts(UserManager<ApplicationUser> users, AppDbContext db, ActiveAccounts active) : IStaffAccounts
{
    public static readonly string[] StaffRoles = [Roles.Admin, Roles.Moderator];

    public async Task<Guid?> FindByEmailAsync(string email) => (await users.FindByEmailAsync(email))?.Id;

    public async Task<string?> RoleOfAsync(Guid userId)
    {
        if (await users.FindByIdAsync(userId.ToString()) is not { } user) return null;
        var roles = await users.GetRolesAsync(user);
        return StaffRoles.FirstOrDefault(roles.Contains);
    }

    public async Task SetRoleAsync(Guid userId, string? role)
    {
        var user = await users.FindByIdAsync(userId.ToString()) ?? throw new InvalidOperationException("Compte introuvable.");
        foreach (var held in StaffRoles)
        {
            var has = await users.IsInRoleAsync(user, held);
            if (has && held != role) Check(await users.RemoveFromRoleAsync(user, held));
            if (!has && held == role) Check(await users.AddToRoleAsync(user, held));
        }
        active.Forget(userId);
    }

    public async Task<IReadOnlyList<Guid>> AllAsync(CancellationToken ct = default) =>
        await db.UserRoles.Where(ur => db.Roles.Any(r => r.Id == ur.RoleId && StaffRoles.Contains(r.Name))).Select(ur => ur.UserId).Distinct().ToListAsync(ct);

    private static void Check(IdentityResult result)
    {
        if (!result.Succeeded) throw new InvalidOperationException(string.Join(" ", result.Errors.Select(e => e.Description)));
    }
}
