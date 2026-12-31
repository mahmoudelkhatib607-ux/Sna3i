using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

internal sealed class ReportRepository(AppDbContext db) : IReportRepository
{
    public async Task<Report?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.Reports.FindAsync([id], ct);

    public void Add(Report report) => db.Reports.Add(report);

    public Task<bool> HasOpenAutomaticReportAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default) =>
        db.Reports.AnyAsync(r => r.ReporterId == null && r.TargetType == targetType && r.TargetId == targetId && r.Status == ReportStatus.Open, ct);

    public Task<bool> HasOpenReportAsync(Guid reporterId, ReportTargetType targetType, Guid targetId, CancellationToken ct = default) =>
        db.Reports.AnyAsync(r => r.ReporterId == reporterId && r.TargetType == targetType
                                 && r.TargetId == targetId && r.Status == ReportStatus.Open, ct);

    public async Task<IReadOnlyList<Report>> GetOpenOnTargetAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default) =>
        await db.Reports
            .Where(r => r.Status == ReportStatus.Open && r.TargetType == targetType && r.TargetId == targetId)
            .ToListAsync(ct);
}
