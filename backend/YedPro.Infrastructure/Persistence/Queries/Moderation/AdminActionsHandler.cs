using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetAdminActionsHandler(AppDbContext db) : IQueryHandler<GetAdminActionsQuery, AdminActionsPageDto>
{
    private const int MaxTake = 100;
    private const string NoAccent = "Latin1_General_CI_AI";

    public async Task<Result<AdminActionsPageDto>> Handle(GetAdminActionsQuery query, CancellationToken ct)
    {
        var q = db.AdminActions.AsNoTracking();
        if (query.AdminId is { } adminId) q = q.Where(a => a.AdminId == adminId);
        if (KindsOf(query.Group) is { } kinds) q = q.Where(a => kinds.Contains(a.Kind));
        var text = query.Text?.Trim();
        if (!string.IsNullOrEmpty(text))
            q = q.Where(a => EF.Functions.Collate(a.UserName!, NoAccent).Contains(text)
                             || EF.Functions.Collate(a.Subject!, NoAccent).Contains(text)
                             || EF.Functions.Collate(a.Reason!, NoAccent).Contains(text));

        var admins = await db.Users.AsNoTracking().Where(u => db.AdminActions.Any(a => a.AdminId == u.Id))
            .OrderBy(u => u.FullName).Select(u => new AdminNameDto(u.Id, u.FullName)).ToListAsync(ct);
        var page = q.OrderByDescending(a => a.CreatedAt).ThenBy(a => a.Id)
            .Skip(Math.Max(0, query.Skip)).Take(Math.Clamp(query.Take, 1, MaxTake));
        return new AdminActionsPageDto(await q.CountAsync(ct), admins, await ToDtosAsync(page, ct));
    }

    public static Task<List<AdminActionDto>> ToDtosAsync(IQueryable<AdminAction> actions, CancellationToken ct) =>
        actions.Select(a => new AdminActionDto(a.Id, a.AdminId, a.Admin.FullName, a.Kind, a.UserId, a.UserName, a.Subject, a.Reason, a.CreatedAt))
            .ToListAsync(ct);

    private static AdminActionKind[]? KindsOf(AdminActionGroup group) => group switch
    {
        AdminActionGroup.Suspensions => [AdminActionKind.UserSuspended, AdminActionKind.UserReactivated],
        AdminActionGroup.Warnings => [AdminActionKind.UserWarned],
        AdminActionGroup.Verifications => [AdminActionKind.ArtisanVerified, AdminActionKind.VerificationRejected],
        AdminActionGroup.Contents => [AdminActionKind.ReviewHidden, AdminActionKind.PostDeleted, AdminActionKind.CommentDeleted,
            AdminActionKind.ListingDeleted, AdminActionKind.ListingWithdrawn, AdminActionKind.ListingRestored,
            AdminActionKind.JobRequestDeleted, AdminActionKind.StoryDeleted],
        AdminActionGroup.Settings => [AdminActionKind.ArtisanFeatured, AdminActionKind.ArtisanUnfeatured, AdminActionKind.BroadcastSent,
            AdminActionKind.CatalogAdded, AdminActionKind.CatalogChanged, AdminActionKind.CatalogRemoved, AdminActionKind.StaffAdded,
            AdminActionKind.StaffRemoved, AdminActionKind.BannedWordAdded, AdminActionKind.BannedWordRemoved, AdminActionKind.DataExported],
        AdminActionGroup.Reports => [AdminActionKind.ReportDismissed],
        _ => null
    };
}
