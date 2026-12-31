using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;
using YedPro.Application.Support;

namespace YedPro.Infrastructure.Persistence.Queries.Support;

internal sealed class SupportQueryHandlers(AppDbContext db)
    : IQueryHandler<GetMySupportRequestsQuery, IReadOnlyList<SupportRequestDto>>, IQueryHandler<GetSupportRequestsQuery, AdminSupportPageDto>
{
    public async Task<Result<IReadOnlyList<SupportRequestDto>>> Handle(GetMySupportRequestsQuery query, CancellationToken ct)
    {
        var requests = await db.SupportRequests.AsNoTracking().Where(r => r.UserId == query.UserId)
            .OrderByDescending(r => r.UpdatedAt).Take(30).Include(r => r.Messages).ToListAsync(ct);
        return Result.Success<IReadOnlyList<SupportRequestDto>>(requests.Select(r => new SupportRequestDto(r.Id, r.Topic, r.Status, r.CreatedAt, r.UpdatedAt,
            r.Messages.OrderBy(m => m.CreatedAt).Select(m => new SupportMessageDto(m.Id, m.FromStaff, m.Body, m.CreatedAt)).ToList())).ToList());
    }

    public async Task<Result<AdminSupportPageDto>> Handle(GetSupportRequestsQuery query, CancellationToken ct)
    {
        var all = db.SupportRequests.AsNoTracking();
        if (query.Status is { } status) all = all.Where(r => r.Status == status);
        var ordered = query.Status == SupportStatus.Waiting
            ? all.OrderBy(r => r.UpdatedAt)
            : all.OrderBy(r => r.Status == SupportStatus.Waiting ? 0 : 1).ThenByDescending(r => r.UpdatedAt);
        var page = await ordered.ThenBy(r => r.Id).Skip(Math.Max(0, query.Skip)).Take(Math.Clamp(query.Take, 1, 50))
            .Include(r => r.User).Include(r => r.Messages).ThenInclude(m => m.Author).AsSplitQuery().ToListAsync(ct);
        return new AdminSupportPageDto(await all.CountAsync(ct), page.Select(r => new AdminSupportRequestDto(r.Id, r.UserId, r.ContactName,
            r.ContactEmail, r.User?.AvatarUrl, r.Topic, r.Status, r.CreatedAt, r.UpdatedAt,
            r.Messages.OrderBy(m => m.CreatedAt).Select(m => new SupportMessageDto(m.Id, m.FromStaff, m.Body, m.CreatedAt)
            {
                Author = m.FromStaff ? m.Author?.FullName : null
            }).ToList())).ToList());
    }
}
