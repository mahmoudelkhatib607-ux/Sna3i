using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class JobRequestRepository(AppDbContext db) : IJobRequestRepository
{
    public async Task<JobRequest?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.JobRequests.FindAsync([id], ct);

    public Task<JobRequest?> GetWithResponsesAsync(Guid id, CancellationToken ct = default) =>
        db.JobRequests.Include(j => j.Responses).FirstOrDefaultAsync(j => j.Id == id, ct);

    public void Add(JobRequest jobRequest) => db.JobRequests.Add(jobRequest);

    public Task<int> CountPublishedSinceAsync(Guid clientId, DateTime sinceUtc, CancellationToken ct = default) =>
        db.JobRequests.CountAsync(j => j.ClientId == clientId && j.CreatedAt > sinceUtc, ct);

    public async Task<Guid?> FindForQuoteAsync(Guid conversationId, Guid artisanId, Guid? requestedId, CancellationToken ct = default)
    {
        if (requestedId is { } requested && await db.JobRequestResponses.AnyAsync(r =>
                r.JobRequestId == requested && r.ArtisanId == artisanId && r.ConversationId == conversationId, ct))
            return requested;

        return await db.JobRequestResponses
            .Where(r => r.ConversationId == conversationId && r.ArtisanId == artisanId && r.JobRequest.Status == JobRequestStatus.Open)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => (Guid?)r.JobRequestId)
            .FirstOrDefaultAsync(ct);
    }
}
