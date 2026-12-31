using Microsoft.EntityFrameworkCore;
using YedPro.Application.Support;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class SupportRepository(AppDbContext db) : ISupportRepository
{
    public Task<SupportRequest?> GetAsync(Guid id, CancellationToken ct = default) =>
        db.SupportRequests.Include(r => r.Messages).FirstOrDefaultAsync(r => r.Id == id, ct);

    public Task<int> CountWaitingAsync(Guid? userId, string? email, CancellationToken ct = default) =>
        db.SupportRequests.CountAsync(r => r.Status == SupportStatus.Waiting
            && (userId != null ? r.UserId == userId : r.UserId == null && r.ContactEmail == email), ct);

    public void Add(SupportRequest request) => db.SupportRequests.Add(request);
}
