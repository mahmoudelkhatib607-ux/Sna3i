using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class VerificationDocumentRepository(AppDbContext db) : IVerificationDocumentRepository
{
    public async Task<VerificationDocument?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.VerificationDocuments.FindAsync([id], ct);

    public Task<int> CountAsync(Guid userId, CancellationToken ct = default) =>
        db.VerificationDocuments.CountAsync(d => d.UserId == userId, ct);

    public async Task<IReadOnlyList<VerificationDocument>> GetReplaceableAsync(Guid userId, DocumentType type,
        CancellationToken ct = default) =>
        await db.VerificationDocuments
            .Where(d => d.UserId == userId && d.Type == type && d.Status != DocumentStatus.Approved).ToListAsync(ct);

    public async Task<IReadOnlyList<VerificationDocument>> GetPendingAsync(Guid userId, CancellationToken ct = default) =>
        await db.VerificationDocuments
            .Where(d => d.UserId == userId && d.Status == DocumentStatus.Pending).ToListAsync(ct);

    public void Add(VerificationDocument document) => db.VerificationDocuments.Add(document);

    public void Remove(VerificationDocument document) => db.VerificationDocuments.Remove(document);
}
