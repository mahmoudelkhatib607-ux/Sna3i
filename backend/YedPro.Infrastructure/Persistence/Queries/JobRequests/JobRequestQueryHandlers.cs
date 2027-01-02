using Microsoft.EntityFrameworkCore;
using YedPro.Application.JobRequests.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.JobRequests;

internal sealed class GetMyJobRequestsHandler(AppDbContext db) : IQueryHandler<GetMyJobRequestsQuery, IReadOnlyList<JobRequestDto>>
{
    public async Task<Result<IReadOnlyList<JobRequestDto>>> Handle(GetMyJobRequestsQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<JobRequestDto>>(await JobRequestProjection.ProjectAsync(
            db.JobRequests.AsNoTracking().Where(j => j.ClientId == query.ClientId)
                .OrderBy(j => j.Status).ThenByDescending(j => j.CreatedAt).Take(50),
            query.ClientId, ct));
}

internal sealed class GetOpenJobRequestsHandler(AppDbContext db) : IQueryHandler<GetOpenJobRequestsQuery, IReadOnlyList<JobRequestDto>>
{
    public async Task<Result<IReadOnlyList<JobRequestDto>>> Handle(GetOpenJobRequestsQuery query, CancellationToken ct)
    {
        var me = query.ArtisanId;
        var blocked = SocialRules.BlockedWith(db, me);
        var q = db.JobRequests.AsNoTracking()
            .Where(j => j.Status == JobRequestStatus.Open && j.ClientId != me && !blocked.Contains(j.ClientId));
        if (query.TradeId is not null) q = q.Where(j => j.TradeId == query.TradeId);
        else
        {
            var myTrades = db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == me).Select(t => t.TradeId);
            q = q.Where(j => myTrades.Contains(j.TradeId));
        }
        if (query.CityId is not null) q = q.Where(j => j.CityId == query.CityId);
        else if (!string.IsNullOrWhiteSpace(query.Governorate)) q = q.Where(j => j.City!.Governorate == query.Governorate);
        if (query.UrgentOnly) q = q.Where(j => j.IsUrgent);
        return Result.Success<IReadOnlyList<JobRequestDto>>(await JobRequestProjection.ProjectAsync(
            q.OrderByDescending(j => j.IsUrgent).ThenByDescending(j => j.CreatedAt).Take(50), me, ct));
    }
}

internal sealed class GetNearbyJobRequestsHandler(AppDbContext db) : IQueryHandler<GetNearbyJobRequestsQuery, IReadOnlyList<JobRequestDto>>
{
    private const int MaxShown = 10;

    public async Task<Result<IReadOnlyList<JobRequestDto>>> Handle(GetNearbyJobRequestsQuery query, CancellationToken ct)
    {
        var me = query.ArtisanId;
        var blocked = SocialRules.BlockedWith(db, me);
        var suspended = SocialRules.Suspended(db);
        var myTrades = db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == me).Select(t => t.TradeId);
        var governorate = await db.Users.Where(u => u.Id == me && u.City != null)
            .Select(u => u.City!.Governorate).FirstOrDefaultAsync(ct);

        var q = db.JobRequests.AsNoTracking()
            .Where(j => j.Status == JobRequestStatus.Open && j.ClientId != me && myTrades.Contains(j.TradeId)
                        && !blocked.Contains(j.ClientId) && !suspended.Contains(j.ClientId)
                        && !j.Responses.Any(r => r.ArtisanId == me));
        if (governorate is not null) q = q.Where(j => j.City == null || j.City.Governorate == governorate);
        return Result.Success<IReadOnlyList<JobRequestDto>>(await JobRequestProjection.ProjectAsync(
            q.OrderByDescending(j => j.IsUrgent).ThenByDescending(j => j.CreatedAt).Take(MaxShown), me, ct));
    }
}

internal sealed class GetJobRequestHandler(AppDbContext db) : IQueryHandler<GetJobRequestQuery, JobRequestDto>
{
    public async Task<Result<JobRequestDto>> Handle(GetJobRequestQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var job = await db.JobRequests.AsNoTracking().Where(j => j.Id == query.JobRequestId)
            .Select(j => new { j.ClientId, j.Status, Responded = j.Responses.Any(r => r.ArtisanId == me) })
            .FirstOrDefaultAsync(ct);
        if (job is null) return Error.NotFound();
        var allowed = job.ClientId == me || job.Responded || (query.IsArtisan && job.Status == JobRequestStatus.Open);
        if (!allowed || await SocialRules.IsBlockedEitherWayAsync(db, me, job.ClientId) && job.ClientId != me) return Error.NotFound();
        return (await JobRequestProjection.ProjectAsync(
            db.JobRequests.AsNoTracking().Where(j => j.Id == query.JobRequestId), me, ct)).Single();
    }
}

internal static class JobRequestProjection
{
    /// <summary>
    /// Demandes → DTO vus par <paramref name="me"/> : ma réponse éventuelle (artisan) et, pour l'auteur seulement,
    /// les artisans qui ont répondu.
    /// </summary>
    public static async Task<List<JobRequestDto>> ProjectAsync(IQueryable<JobRequest> q, Guid me, CancellationToken ct)
    {
        var rows = await q.Select(j => new
        {
            j.Id, j.ClientId, ClientName = j.Client.FullName, ClientAvatar = j.Client.AvatarUrl,
            j.TradeId, Trade = j.Trade.Name, j.CityId, City = j.City != null ? j.City.Name : null,
            j.Title, j.Description, j.Budget, j.IsUrgent, j.PreferredDate, j.Status, j.CreatedAt, j.AssignedArtisanId,
            Photos = j.Photos.OrderBy(p => p.SortOrder).Select(p => p.Url).ToArray(),
            ResponsesCount = j.Responses.Count,
            MyConv = j.Responses.Where(r => r.ArtisanId == me).Select(r => (Guid?)r.ConversationId).FirstOrDefault(),
            Responses = j.ClientId == me
                ? j.Responses.OrderBy(r => r.CreatedAt).Select(r => new JobResponseDto(
                    r.ArtisanId, r.Artisan.FullName, r.Artisan.AvatarUrl,
                    r.Artisan.ArtisanProfile != null && r.Artisan.ArtisanProfile.IsVerified,
                    r.Artisan.ArtisanProfile != null ? r.Artisan.ArtisanProfile.AverageRating : 0,
                    r.ConversationId, r.CreatedAt)).ToList()
                : null
        }).ToListAsync(ct);

        return rows.Select(j => new JobRequestDto(j.Id, j.ClientId, j.ClientName, j.ClientAvatar, j.TradeId, j.Trade,
            j.CityId, j.City, j.Title, j.Description, j.Budget, j.IsUrgent, j.PreferredDate, j.Status, j.CreatedAt,
            j.Photos, j.ResponsesCount)
        {
            IsMine = j.ClientId == me,
            RespondedByMe = j.MyConv is not null,
            MyConversationId = j.MyConv,
            AssignedArtisanId = j.AssignedArtisanId,
            Responses = j.Responses
        }).ToList();
    }
}
