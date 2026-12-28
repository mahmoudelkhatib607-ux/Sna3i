using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

[ApiController]
[Route("artisans")]
public class ArtisansController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly FileStorageService _files;
    public ArtisansController(AppDbContext db, FileStorageService files)
    {
        _db = db;
        _files = files;
    }

    /// <summary>
    /// GET /artisans — recherche filtrée (métier, ville, dispo, urgence, mieux notés).
    /// Avec lat/lng : distance depuis cette position (à l'échelle de la ville), rayon facultatif,
    /// tri du plus proche au plus loin. skip/take pour paginer (take = 0 : tout).
    /// </summary>
    [HttpGet]
    public async Task<IEnumerable<ArtisanCardDto>> Search(
        [FromQuery] int? tradeId, [FromQuery] int? cityId,
        [FromQuery] Availability? availability, [FromQuery] bool topRated = false,
        [FromQuery] string? q = null, [FromQuery] bool urgent = false,
        [FromQuery] double? lat = null, [FromQuery] double? lng = null, [FromQuery] double? radiusKm = null,
        [FromQuery] int skip = 0, [FromQuery] int take = 0)
    {
        var query = _db.ArtisanProfiles.AsQueryable();
        if (User.Identity?.IsAuthenticated == true)
        {
            var blocked = SocialRules.BlockedWith(_db, User.GetUserId());
            query = query.Where(p => !blocked.Contains(p.UserId));
        }

        if (tradeId is not null)
            query = query.Where(p => p.ArtisanTrades.Any(at => at.TradeId == tradeId));
        if (cityId is not null)
            query = query.Where(p => p.User.CityId == cityId);
        if (availability is not null)
            query = query.Where(p => p.Availability == availability);
        if (urgent)
            query = query.Where(p => p.AcceptsUrgent);
        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(p =>
                p.User.FullName.Contains(q) ||
                p.ArtisanTrades.Any(at => at.Trade.Name.Contains(q)));

        skip = Math.Max(0, skip);
        take = Math.Clamp(take, 0, 500);
        var geo = lat is >= -90 and <= 90 && lng is >= -180 and <= 180;

        List<Guid> ids;
        Dictionary<Guid, double> distances = new();
        if (geo)
        {
            // Phase 1 : positions (ville) de tous les candidats, tri par distance en mémoire.
            var points = await query.Where(p => p.User.City != null)
                .Select(p => new { p.UserId, p.User.City!.Latitude, p.User.City.Longitude, p.IsVerified, p.AverageRating })
                .ToListAsync();
            var ranked = points
                .Select(x => new { x.UserId, x.IsVerified, x.AverageRating, D = Geo.DistanceKm(lat!.Value, lng!.Value, x.Latitude, x.Longitude) })
                .Where(x => radiusKm is null || x.D <= radiusKm)
                .OrderBy(x => Math.Round(x.D, 1))
                .ThenByDescending(x => topRated ? x.AverageRating : (x.IsVerified ? 1 : 0))
                .ThenByDescending(x => x.AverageRating)
                .Skip(skip);
            if (take > 0) ranked = ranked.Take(take);
            var list = ranked.ToList();
            ids = list.Select(x => x.UserId).ToList();
            distances = list.ToDictionary(x => x.UserId, x => Math.Round(x.D, 1));
        }
        else
        {
            query = topRated
                ? query.OrderByDescending(p => p.AverageRating).ThenByDescending(p => p.ReviewsCount)
                : query.OrderByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating);
            var paged = query.Skip(skip);
            if (take > 0) paged = paged.Take(take);
            ids = await paged.Select(p => p.UserId).ToListAsync();
        }

        // Phase 2 : cartes des artisans retenus, dans l'ordre calculé.
        var cards = await _db.ArtisanProfiles.Where(p => ids.Contains(p.UserId)).Select(p => new
        {
            Card = new ArtisanCardDto(
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                p.User.City != null ? p.User.City.Name : null,
                p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability),
            p.AcceptsUrgent,
            Lat = p.User.City != null ? (double?)p.User.City.Latitude : null,
            Lng = p.User.City != null ? (double?)p.User.City.Longitude : null
        }).ToListAsync();
        var byId = cards.ToDictionary(c => c.Card.UserId);
        return ids.Where(byId.ContainsKey).Select(id =>
        {
            var c = byId[id];
            double? jLat = null, jLng = null;
            if (c.Lat is { } la && c.Lng is { } lo && la != 0)
                (jLat, jLng) = Geo.Jitter(id, la, lo);
            return c.Card with
            {
                AcceptsUrgent = c.AcceptsUrgent,
                DistanceKm = distances.TryGetValue(id, out var d) ? d : null,
                Lat = jLat,
                Lng = jLng
            };
        }).ToList();
    }

    /// <summary>GET /artisans/{id} — profil + portfolio + avis.</summary>
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ArtisanDetailDto>> Detail(Guid id)
    {
        Guid? me = User.Identity?.IsAuthenticated == true ? User.GetUserId() : null;
        // Profil invisible pour les personnes que l'artisan a bloquées.
        if (me is not null && await _db.UserBlocks.AnyAsync(b => b.BlockerId == id && b.BlockedId == me))
            return NotFound();
        var blockedByMe = me is not null && await _db.UserBlocks.AnyAsync(b => b.BlockerId == me && b.BlockedId == id);

        var p = await _db.ArtisanProfiles
            .Include(x => x.User).ThenInclude(u => u.City)
            .Include(x => x.ArtisanTrades).ThenInclude(at => at.Trade)
            .FirstOrDefaultAsync(x => x.UserId == id);
        if (p is null) return NotFound();

        if (me != id) await RecordViewAsync(id, me);

        var portfolio = blockedByMe
            ? new List<PostDto>()
            : await PostProjection.ToDtosAsync(_db,
                _db.Posts.Where(po => po.AuthorId == id).OrderByDescending(po => po.CreatedAt).Take(60), me);

        var reviews = await _db.Reviews
            .Where(r => r.ArtisanId == id && !r.IsHidden)
            .Include(r => r.Client)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new ReviewDto(r.Id, r.ClientId, r.Client.FullName, r.Rating, r.Comment, r.CreatedAt)
            {
                IsVerified = r.IsVerified
            })
            .ToListAsync();

        // Avis possible : devis accepté avec cet artisan et pas encore d'avis.
        var canReview = me is not null && me != id && !blockedByMe
            && !reviews.Any(r => r.ClientId == me)
            && !await _db.Reviews.AnyAsync(r => r.ArtisanId == id && r.ClientId == me)
            && await ReviewsController.EligibleQuoteAsync(_db, me.Value, id) is not null;

        // État d'abonnement : "suivi par moi" seulement si l'appelant est authentifié.
        var followersCount = await _db.Follows.CountAsync(f => f.ArtisanId == id);
        var isFollowedByMe = me != null
            && await _db.Follows.AnyAsync(f => f.ArtisanId == id && f.FollowerId == me);

        var response = await ResponseStats.ComputeAsync(_db, id);
        var beforeAfter = blockedByMe ? new List<PortfolioItemDto>() : await _db.PortfolioItems
            .Where(x => x.ArtisanId == id).OrderByDescending(x => x.CreatedAt).Take(30)
            .Select(x => new PortfolioItemDto(x.Id, x.Title, x.Description, x.BeforeUrl, x.AfterUrl, x.CreatedAt))
            .ToListAsync();

        return new ArtisanDetailDto(
            p.UserId, p.User.FullName, p.User.AvatarUrl, p.Bio,
            p.User.City != null ? p.User.City.Name : null,
            p.YearsExperience, p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
            p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability, portfolio, reviews,
            isFollowedByMe, followersCount)
        {
            CanReview = canReview,
            BlockedByMe = blockedByMe,
            AcceptsUrgent = p.AcceptsUrgent,
            PhoneVerified = p.User.PhoneNumberConfirmed,
            ResponseTimeLabel = response.Label,
            FastResponder = response.Fast,
            BeforeAfter = beforeAfter
        };
    }

    /// <summary>PUT /artisans/{id} — l'artisan met à jour son propre profil.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, UpdateArtisanProfileDto dto)
    {
        if (User.GetUserId() != id) return Forbid();

        var p = await _db.ArtisanProfiles
            .Include(x => x.ArtisanTrades).Include(x => x.User)
            .FirstOrDefaultAsync(x => x.UserId == id);
        if (p is null) return NotFound();

        p.Bio = dto.Bio;
        p.YearsExperience = dto.YearsExperience;
        p.Availability = dto.Availability;
        if (dto.AcceptsUrgent is not null) p.AcceptsUrgent = dto.AcceptsUrgent.Value;
        if (dto.CityId is not null) p.User.CityId = dto.CityId;

        if (dto.TradeIds is not null)
        {
            p.ArtisanTrades.Clear();
            foreach (var tid in dto.TradeIds.Distinct())
                p.ArtisanTrades.Add(new Models.ArtisanTrade { ArtisanProfileUserId = id, TradeId = tid });
        }

        await _db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>POST /artisans/me/avatar — téléverser la photo de profil.</summary>
    [Authorize]
    [HttpPost("me/avatar")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<ActionResult<object>> UploadAvatar(IFormFile file, CancellationToken ct)
    {
        if (file is null) return BadRequest("Fichier manquant (champ 'file').");
        var me = User.GetUserId();
        var user = await _db.Users.FindAsync(me);
        if (user is null) return NotFound();

        try
        {
            var url = await _files.SaveAsync(file, ct);
            user.AvatarUrl = url;
            await _db.SaveChangesAsync();
            return Ok(new { avatarUrl = url });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    // ---------------- Visites du profil ----------------

    /// <summary>Une visite par visiteur et par jour (connecté : son id ; anonyme : empreinte IP + navigateur hachée).</summary>
    private async Task RecordViewAsync(Guid artisanId, Guid? me)
    {
        var key = me?.ToString("N") ?? "a:" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes($"{HttpContext.Connection.RemoteIpAddress}|{Request.Headers.UserAgent}")))[..32];
        var day = TunisTime.Today;
        if (await _db.ProfileViews.AnyAsync(v => v.ArtisanId == artisanId && v.Day == day && v.VisitorKey == key)) return;
        try
        {
            await _db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO ProfileViews (ArtisanId, VisitorKey, Day, ViewedAt) VALUES ({artisanId}, {key}, {day.ToDateTime(TimeOnly.MinValue)}, {DateTime.UtcNow})");
        }
        catch (Microsoft.Data.SqlClient.SqlException) { /* visite simultanée déjà comptée */ }
    }

    // ---------------- Tableau de bord ----------------

    /// <summary>GET /artisans/me/dashboard?days=30 — statistiques de l'artisan sur la période (et la précédente).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpGet("me/dashboard")]
    public async Task<ActionResult<DashboardDto>> Dashboard([FromQuery] int days = 30)
    {
        var me = User.GetUserId();
        days = days is 7 or 30 or 90 ? days : 30;
        var profile = await _db.ArtisanProfiles.Include(p => p.User).FirstOrDefaultAsync(p => p.UserId == me);
        if (profile is null) return NotFound();

        var today = TunisTime.Today;
        var from = today.AddDays(-(days - 1));
        var prevFrom = from.AddDays(-days);
        var fromUtc = TunisTime.ToUtc(from, 0);
        var prevFromUtc = TunisTime.ToUtc(prevFrom, 0);

        var viewRows = await _db.ProfileViews.Where(v => v.ArtisanId == me && v.Day >= prevFrom)
            .GroupBy(v => v.Day).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync();
        var byDay = viewRows.ToDictionary(r => r.Day, r => r.Count);
        var series = Enumerable.Range(0, days).Select(i => from.AddDays(i))
            .Select(d => new DayCountDto(d.ToString("yyyy-MM-dd"), byDay.GetValueOrDefault(d))).ToList();
        var views = viewRows.Where(r => r.Day >= from).Sum(r => r.Count);
        var viewsPrev = viewRows.Where(r => r.Day < from).Sum(r => r.Count);

        var contacts = await _db.Conversations.CountAsync(c => c.ArtisanId == me && c.CreatedAt >= fromUtc);
        var contactsPrev = await _db.Conversations.CountAsync(c => c.ArtisanId == me && c.CreatedAt >= prevFromUtc && c.CreatedAt < fromUtc);

        var response = await ResponseStats.ComputeAsync(_db, me);

        var quotes = await _db.Quotes.Where(q => q.ArtisanId == me && q.CreatedAt >= fromUtc)
            .Select(q => new { q.Status, q.Total }).ToListAsync();
        var accepted = new[] { QuoteStatus.Accepted, QuoteStatus.InProgress, QuoteStatus.Completed };

        var followers = await _db.Follows.CountAsync(f => f.ArtisanId == me);
        var newFollowers = await _db.Follows.CountAsync(f => f.ArtisanId == me && f.CreatedAt >= fromUtc);
        var now = DateTime.UtcNow;
        var upcoming = await _db.Appointments.CountAsync(a => a.ArtisanId == me && a.Status == AppointmentStatus.Confirmed && a.StartAt > now);
        var pendingAppts = await _db.Appointments.CountAsync(a => a.ArtisanId == me && a.Status == AppointmentStatus.Requested && a.StartAt > now);
        var myTrades = _db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == me).Select(t => t.TradeId);
        var openJobs = await _db.JobRequests.CountAsync(j => j.Status == JobRequestStatus.Open && j.ClientId != me
            && myTrades.Contains(j.TradeId) && !j.Responses.Any(r => r.ArtisanId == me));

        return new DashboardDto(days, views, viewsPrev, series, contacts, contactsPrev,
            response.Rate, response.MedianMinutes is { } m ? Math.Round(m) : null, response.Label, response.Fast,
            quotes.Count, quotes.Count(q => accepted.Contains(q.Status)), quotes.Count(q => q.Status == QuoteStatus.Pending),
            quotes.Count(q => q.Status == QuoteStatus.Completed), quotes.Where(q => accepted.Contains(q.Status)).Sum(q => q.Total),
            profile.AverageRating, profile.ReviewsCount, followers, newFollowers,
            upcoming, pendingAppts, openJobs, profile.IsVerified, profile.User.PhoneNumberConfirmed);
    }

    // ---------------- Portfolio avant / après ----------------

    /// <summary>POST /artisans/me/before-after — ajouter une réalisation (deux photos déjà téléversées).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("me/before-after")]
    public async Task<ActionResult<PortfolioItemDto>> AddBeforeAfter(CreatePortfolioItemDto dto)
    {
        var me = User.GetUserId();
        if (!IsUploadUrl(dto.BeforeUrl) || !IsUploadUrl(dto.AfterUrl)) return BadRequest("Photos invalides.");
        if (await _db.PortfolioItems.CountAsync(x => x.ArtisanId == me) >= 60) return BadRequest("Maximum 60 réalisations.");
        var item = new Models.PortfolioItem
        {
            ArtisanId = me, Title = dto.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            BeforeUrl = dto.BeforeUrl, AfterUrl = dto.AfterUrl
        };
        _db.PortfolioItems.Add(item);
        await _db.SaveChangesAsync();
        return new PortfolioItemDto(item.Id, item.Title, item.Description, item.BeforeUrl, item.AfterUrl, item.CreatedAt);
    }

    /// <summary>DELETE /artisans/me/before-after/{itemId}.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpDelete("me/before-after/{itemId:guid}")]
    public async Task<IActionResult> DeleteBeforeAfter(Guid itemId)
    {
        var n = await _db.PortfolioItems.Where(x => x.Id == itemId && x.ArtisanId == User.GetUserId()).ExecuteDeleteAsync();
        return n == 0 ? NotFound() : NoContent();
    }

    private static bool IsUploadUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == "https" || u.Scheme == "http")
        && u.AbsolutePath.StartsWith("/uploads/", StringComparison.Ordinal);
}
