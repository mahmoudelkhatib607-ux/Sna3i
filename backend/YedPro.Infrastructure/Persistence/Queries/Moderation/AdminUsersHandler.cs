using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Moderation;

internal sealed class GetAdminUsersHandler(AppDbContext db, TimeProvider clock) : IQueryHandler<GetAdminUsersQuery, AdminUsersPageDto>
{
    private const int MaxTake = 100;

    public async Task<Result<AdminUsersPageDto>> Handle(GetAdminUsersQuery query, CancellationToken ct)
    {
        var users = AdminUserFilter.Apply(db, query.Filter, clock.GetUtcNow());
        var total = await users.CountAsync(ct);
        var page = Sort(users, query.Filter.Sort).ThenByDescending(u => u.CreatedAt).ThenBy(u => u.Id)
            .Skip(Math.Max(0, query.Skip)).Take(Math.Clamp(query.Take, 1, MaxTake));
        return new AdminUsersPageDto(total, await RowsAsync(page, ct));
    }

    private IOrderedQueryable<ApplicationUser> Sort(IQueryable<ApplicationUser> users, AdminUserSort sort)
    {
        var reported = AdminUserFilter.ReportedUsers(db);
        return sort switch
        {
            AdminUserSort.MostActive => users.OrderByDescending(u => db.Posts.Count(p => p.AuthorId == u.Id) + db.Listings.Count(l => l.SellerId == u.Id)),
            AdminUserSort.MostReported => users.OrderByDescending(u => reported.Count(id => id == u.Id)),
            // Un compte sans avis (note 0) ou sans profil d'artisan passe après.
            AdminUserSort.BestRated => users.OrderByDescending(u => u.ArtisanProfile!.AverageRating).ThenByDescending(u => u.ArtisanProfile!.ReviewsCount),
            AdminUserSort.LastSeen => users.OrderByDescending(u => u.LastSeenAt),
            _ => users.OrderByDescending(u => u.CreatedAt)
        };
    }

    private async Task<List<AdminUserRowDto>> RowsAsync(IQueryable<ApplicationUser> page, CancellationToken ct)
    {
        var users = await AdminUserProjection.ToDtosAsync(db, page, clock.GetUtcNow(), ct);
        var ids = users.Select(u => u.Id).ToList();
        var facts = await db.Users.AsNoTracking().Where(u => ids.Contains(u.Id)).Select(u => new
        {
            u.Id, Governorate = u.City != null ? u.City.Governorate : null,
            Verified = u.ArtisanProfile != null && u.ArtisanProfile.IsVerified,
            Rating = u.ArtisanProfile != null ? u.ArtisanProfile.AverageRating : 0,
            Reviews = u.ArtisanProfile != null ? u.ArtisanProfile.ReviewsCount : 0,
            Posts = db.Posts.Count(p => p.AuthorId == u.Id), Listings = db.Listings.Count(l => l.SellerId == u.Id),
            Warnings = db.AdminActions.Count(a => a.UserId == u.Id && a.Kind == AdminActionKind.UserWarned)
        }).ToDictionaryAsync(u => u.Id, ct);
        var trades = (await db.ArtisanTrades.AsNoTracking().Where(t => ids.Contains(t.ArtisanProfileUserId))
            .Select(t => new { t.ArtisanProfileUserId, t.Trade.Name }).ToListAsync(ct)).ToLookup(t => t.ArtisanProfileUserId, t => t.Name);
        var reports = (await AdminUserFilter.ReportedUsers(db).Where(id => ids.Contains(id)).ToListAsync(ct)).GroupBy(id => id).ToDictionary(g => g.Key, g => g.Count());

        return users.Select(u => new AdminUserRowDto(u)
        {
            Governorate = facts[u.Id].Governorate, Trades = trades[u.Id].Order().ToArray(), IsVerified = facts[u.Id].Verified,
            Rating = facts[u.Id].Rating, ReviewsCount = facts[u.Id].Reviews, PostsCount = facts[u.Id].Posts,
            ListingsCount = facts[u.Id].Listings, WarningsCount = facts[u.Id].Warnings, OpenReportsCount = reports.GetValueOrDefault(u.Id)
        }).ToList();
    }
}

/// <summary>Filtres de la liste des comptes, communs à l'écran et à l'export.</summary>
internal static class AdminUserFilter
{
    private const string NoAccent = "Latin1_General_CI_AI";

    public static IQueryable<ApplicationUser> Apply(AppDbContext db, AdminUsersFilter f, DateTimeOffset now)
    {
        var users = db.Users.AsNoTracking();

        var text = f.Q?.Trim();
        if (!string.IsNullOrEmpty(text))
            users = users.Where(u => EF.Functions.Collate(u.FullName, NoAccent).Contains(text) || u.Email!.Contains(text) || u.PhoneNumber!.Contains(text));
        if (!string.IsNullOrEmpty(f.Role))
            users = users.Where(u => db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == f.Role)));
        if (f.Role == Roles.Client) users = users.Where(u => u.ArtisanProfile == null);
        if (!string.IsNullOrEmpty(f.Governorate)) users = users.Where(u => u.City!.Governorate == f.Governorate);
        if (f.CityId is { } city) users = users.Where(u => u.CityId == city);
        if (f.TradeId is { } trade) users = users.Where(u => u.ArtisanProfile!.ArtisanTrades.Any(t => t.TradeId == trade));

        if (f.Suspended) users = users.Where(ApplicationUser.SuspendedAt(now));
        var reported = ReportedUsers(db);
        users = f.Status switch
        {
            AdminUserStatus.Active => users.Where(ApplicationUser.NotSuspendedAt(now)),
            AdminUserStatus.Suspended => users.Where(ApplicationUser.SuspendedAt(now)),
            AdminUserStatus.Warned => users.Where(u => db.AdminActions.Any(a => a.UserId == u.Id && a.Kind == AdminActionKind.UserWarned)),
            AdminUserStatus.Reported => users.Where(u => reported.Contains(u.Id)),
            _ => users
        };
        users = f.Badge switch
        {
            AdminUserBadge.Verified => users.Where(u => u.ArtisanProfile!.IsVerified),
            AdminUserBadge.NotVerified => users.Where(u => u.ArtisanProfile != null && !u.ArtisanProfile.IsVerified),
            AdminUserBadge.Pending => users.Where(u => u.ArtisanProfile != null && !u.ArtisanProfile.IsVerified
                && db.VerificationDocuments.Any(d => d.UserId == u.Id && d.Status == DocumentStatus.Pending)),
            AdminUserBadge.Featured => users.Where(u => u.ArtisanProfile!.FeaturedUntil > now.UtcDateTime),
            _ => users
        };
        users = f.Content switch
        {
            AdminUserContent.Posts => users.Where(u => db.Posts.Any(p => p.AuthorId == u.Id)),
            AdminUserContent.Listings => users.Where(u => db.Listings.Any(l => l.SellerId == u.Id)),
            AdminUserContent.None => users.Where(u => !db.Posts.Any(p => p.AuthorId == u.Id) && !db.Listings.Any(l => l.SellerId == u.Id)),
            _ => users
        };
        if (f.Joined is > 0 and <= 3650)
        {
            var since = now.UtcDateTime.AddDays(-f.Joined.Value);
            users = users.Where(u => u.CreatedAt >= since);
        }
        var week = now.UtcDateTime.AddDays(-7);
        var month = now.UtcDateTime.AddDays(-30);
        users = f.Visit switch
        {
            AdminUserVisit.Week => users.Where(u => u.LastSeenAt >= week),
            AdminUserVisit.Old => users.Where(u => u.LastSeenAt < month),
            AdminUserVisit.Never => users.Where(u => u.LastSeenAt == null),
            _ => users
        };
        return f.Rating switch
        {
            AdminUserRating.High => users.Where(u => u.ArtisanProfile!.ReviewsCount > 0 && u.ArtisanProfile.AverageRating >= 4),
            AdminUserRating.Low => users.Where(u => u.ArtisanProfile!.ReviewsCount > 0 && u.ArtisanProfile.AverageRating < 3),
            AdminUserRating.None => users.Where(u => u.ArtisanProfile!.ReviewsCount == 0),
            _ => users
        };
    }

    /// <summary>Un identifiant par signalement à traiter : le compte visé, ou l'auteur du contenu visé.</summary>
    public static IQueryable<Guid> ReportedUsers(AppDbContext db)
    {
        var open = db.Reports.Where(r => r.Status == ReportStatus.Open);
        return open.Where(r => r.TargetType == ReportTargetType.User).Select(r => r.TargetId)
            .Concat(open.Where(r => r.TargetType == ReportTargetType.Post).Join(db.Posts, r => r.TargetId, p => p.Id, (r, p) => p.AuthorId))
            .Concat(open.Where(r => r.TargetType == ReportTargetType.Comment).Join(db.PostComments, r => r.TargetId, c => c.Id, (r, c) => c.UserId))
            .Concat(open.Where(r => r.TargetType == ReportTargetType.Listing).Join(db.Listings, r => r.TargetId, l => l.Id, (r, l) => l.SellerId))
            .Concat(open.Where(r => r.TargetType == ReportTargetType.JobRequest).Join(db.JobRequests, r => r.TargetId, j => j.Id, (r, j) => j.ClientId))
            .Concat(open.Where(r => r.TargetType == ReportTargetType.Story).Join(db.Stories, r => r.TargetId, s => s.Id, (r, s) => s.AuthorId));
    }
}

internal static class AdminUserProjection
{
    /// <summary>Comptes avec leurs rôles et leur suspension en cours, dans l'ordre de la requête.</summary>
    public static async Task<List<AdminUserDto>> ToDtosAsync(AppDbContext db, IQueryable<ApplicationUser> users, DateTimeOffset now, CancellationToken ct)
    {
        var suspensionLimit = ApplicationUser.SuspensionThreshold(now);
        var page = await users.Select(u => new
            {
                u.Id, u.FullName, u.Email, u.PhoneNumber, u.AvatarUrl, City = u.City != null ? u.City.Name : null,
                u.CreatedAt, u.LastSeenAt, Suspended = u.LockoutEnd >= suspensionLimit || u.SuspendedUntil > now, u.SuspendedUntil,
                FeaturedUntil = u.ArtisanProfile != null ? u.ArtisanProfile.FeaturedUntil : null
            }).ToListAsync(ct);

        var ids = page.Select(u => u.Id).ToList();
        var roles = (await db.UserRoles.Where(ur => ids.Contains(ur.UserId))
            .Join(db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, r.Name }).ToListAsync(ct)).ToLookup(r => r.UserId, r => r.Name!);
        var suspensions = (await db.Suspensions.AsNoTracking().Where(s => ids.Contains(s.UserId) && s.LiftedAt == null)
            .Select(s => new { s.UserId, s.Reason, s.SuspendedAt, By = s.SuspendedBy.FullName }).ToListAsync(ct))
            .GroupBy(s => s.UserId).ToDictionary(g => g.Key, g => g.MaxBy(s => s.SuspendedAt)!);

        return page.Select(u =>
        {
            var s = u.Suspended ? suspensions.GetValueOrDefault(u.Id) : null;
            return new AdminUserDto(u.Id, u.FullName, u.Email, u.PhoneNumber, u.AvatarUrl, u.City,
                roles[u.Id].Order().ToArray(), u.CreatedAt, u.LastSeenAt, u.Suspended, s?.SuspendedAt, s?.Reason, s?.By)
            {
                SuspendedUntil = u.Suspended ? u.SuspendedUntil : null,
                FeaturedUntil = u.FeaturedUntil > now.UtcDateTime ? u.FeaturedUntil : null
            };
        }).ToList();
    }
}
