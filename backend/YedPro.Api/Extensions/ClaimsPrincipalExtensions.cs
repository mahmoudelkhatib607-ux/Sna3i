using System.Security.Claims;

namespace YedPro.Api;

public static class ClaimsPrincipalExtensions
{
    /// <summary>Administrateur ou modérateur.</summary>
    public static bool IsStaff(this ClaimsPrincipal user) => user.IsInRole(Roles.Admin) || user.IsInRole(Roles.Moderator);

    public static Guid GetUserId(this ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier)
                  ?? user.FindFirstValue("sub")
                  ?? throw new InvalidOperationException("User id claim missing.");
        return Guid.Parse(raw);
    }
}
