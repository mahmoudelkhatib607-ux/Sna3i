using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries.Messaging;

internal sealed class MessagingLookups(AppDbContext db) : IMessagingLookups
{
    public Task<ContactCard?> FindArtisanAsync(Guid artisanId, CancellationToken ct = default) =>
        db.Users.AsNoTracking()
            .Where(u => u.Id == artisanId && u.ArtisanProfile != null)
            .Select(u => new ContactCard(u.FullName, u.AvatarUrl))
            .FirstOrDefaultAsync(ct);

    public Task<bool> PostExistsAsync(Guid postId, CancellationToken ct = default) =>
        db.Posts.AnyAsync(p => p.Id == postId, ct);
}
