using Microsoft.EntityFrameworkCore;

namespace Sna3i.Infrastructure.Persistence.Repositories;

internal sealed class UserDirectory(AppDbContext db) : IUserDirectory
{
    public Task<string?> GetFullNameAsync(Guid userId, CancellationToken ct = default) =>
        db.Users.Where(u => u.Id == userId).Select(u => (string?)u.FullName).FirstOrDefaultAsync(ct);
}
