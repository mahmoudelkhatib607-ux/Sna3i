using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class UserDirectory(AppDbContext db) : IUserDirectory
{
    public Task<string?> GetFullNameAsync(Guid userId, CancellationToken ct = default) =>
        db.Users.Where(u => u.Id == userId).Select(u => (string?)u.FullName).FirstOrDefaultAsync(ct);
}
