using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Commands;
using YedPro.Application.Moderation.Queries;
using YedPro.Infrastructure.Persistence.Repositories.Moderation;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class BroadcastQueryHandlers(AppDbContext db, IBroadcasts broadcasts)
    : IQueryHandler<CountAudienceQuery, AudienceDto>, IQueryHandler<GetBroadcastsQuery, IReadOnlyList<BroadcastDto>>
{
    public async Task<Result<AudienceDto>> Handle(CountAudienceQuery query, CancellationToken ct) =>
        new AudienceDto(await broadcasts.CountAsync(query.Audience, query.AdminId, ct));

    public async Task<Result<IReadOnlyList<BroadcastDto>>> Handle(GetBroadcastsQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<BroadcastDto>>(await db.Broadcasts.AsNoTracking().OrderByDescending(b => b.CreatedAt).Take(50)
            .Select(b => new BroadcastDto(b.Id, b.Title, b.Body, b.TitleAr, b.BodyAr, b.Role, b.Trade != null ? b.Trade.Name : null,
                b.Governorate, b.Recipients, b.Admin.FullName, b.CreatedAt)).ToListAsync(ct));
}

internal sealed class GetStaffHandler(AppDbContext db) : IQueryHandler<GetStaffQuery, IReadOnlyList<StaffMemberDto>>
{
    public async Task<Result<IReadOnlyList<StaffMemberDto>>> Handle(GetStaffQuery query, CancellationToken ct)
    {
        var staffRoles = StaffAccounts.StaffRoles;
        var members = await (from ur in db.UserRoles
                             join r in db.Roles on ur.RoleId equals r.Id
                             join u in db.Users on ur.UserId equals u.Id
                             where staffRoles.Contains(r.Name)
                             orderby r.Name, u.FullName
                             select new StaffMemberDto(u.Id, u.FullName, u.Email, u.AvatarUrl, r.Name!, u.LastSeenAt)).ToListAsync(ct);
        return Result.Success<IReadOnlyList<StaffMemberDto>>(members);
    }
}

internal sealed class GetBannedWordsHandler(AppDbContext db) : IQueryHandler<GetBannedWordsQuery, IReadOnlyList<BannedWordDto>>
{
    public async Task<Result<IReadOnlyList<BannedWordDto>>> Handle(GetBannedWordsQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<BannedWordDto>>(await db.BannedWords.AsNoTracking().OrderBy(w => w.Text)
            .Select(w => new BannedWordDto(w.Id, w.Text, w.Kind, w.CreatedAt)).ToListAsync(ct));
}
