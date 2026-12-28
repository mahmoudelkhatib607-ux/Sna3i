using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Hubs;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>
/// Demandes de travaux : le client décrit son besoin (métier, ville, photos, urgence) ;
/// les artisans du métier sont notifiés et répondent, ce qui ouvre la conversation
/// où ils pourront envoyer un devis rattaché à la demande.
/// </summary>
[Authorize]
[ApiController]
[Route("job-requests")]
public class JobRequestsController : ControllerBase
{
    private const int MaxNotified = 100;

    private readonly AppDbContext _db;
    private readonly NotificationService _notify;
    private readonly IHubContext<ChatHub> _chat;

    public JobRequestsController(AppDbContext db, NotificationService notify, IHubContext<ChatHub> chat)
    {
        _db = db;
        _notify = notify;
        _chat = chat;
    }

    /// <summary>POST /job-requests — publier une demande ; notifie les artisans du métier (ville puis gouvernorat).</summary>
    [HttpPost]
    public async Task<ActionResult<JobRequestDto>> Create(CreateJobRequestDto dto)
    {
        var me = User.GetUserId();
        if (!await _db.Trades.AnyAsync(t => t.Id == dto.TradeId)) return BadRequest("Métier inconnu.");
        City? city = null;
        if (dto.CityId is { } cid && (city = await _db.Cities.FindAsync(cid)) is null) return BadRequest("Ville inconnue.");
        if (dto.PhotoUrls.Any(u => !IsUploadUrl(u))) return BadRequest("Photo invalide.");
        if (await _db.JobRequests.CountAsync(j => j.ClientId == me && j.CreatedAt > DateTime.UtcNow.AddDays(-1)) >= 10)
            return StatusCode(StatusCodes.Status429TooManyRequests, "Vous avez publié beaucoup de demandes aujourd'hui. Réessayez demain.");

        var job = new JobRequest
        {
            ClientId = me,
            TradeId = dto.TradeId,
            CityId = dto.CityId,
            Title = dto.Title.Trim(),
            Description = dto.Description.Trim(),
            Budget = dto.Budget,
            IsUrgent = dto.IsUrgent,
            PreferredDate = dto.PreferredDate?.Date,
            Photos = dto.PhotoUrls.Select((u, i) => new JobRequestPhoto { Url = u, SortOrder = i }).ToList()
        };
        _db.JobRequests.Add(job);
        await _db.SaveChangesAsync();

        // Artisans à prévenir : même métier, même ville d'abord, puis même gouvernorat (hors blocages).
        var blocked = SocialRules.BlockedWith(_db, me);
        var candidates = _db.ArtisanProfiles
            .Where(p => p.UserId != me && !blocked.Contains(p.UserId) && p.User.LockoutEnd == null
                        && p.ArtisanTrades.Any(t => t.TradeId == dto.TradeId));
        if (city is not null)
            candidates = candidates.Where(p => p.User.CityId == city.Id || p.User.City!.Governorate == city.Governorate);
        var targets = await candidates
            .OrderByDescending(p => city != null && p.User.CityId == city.Id)
            .ThenByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating)
            .Select(p => p.UserId).Take(MaxNotified).ToListAsync();

        var trade = await _db.Trades.Where(t => t.Id == dto.TradeId).Select(t => t.Name).FirstAsync();
        var jobBody = city is null
            ? Loc.T("{0} : {1}", Loc.T(trade), job.Title)
            : Loc.T("{0} à {1} : {2}", Loc.T(trade), Loc.T(city.Name), job.Title);
        await _notify.PushManyAsync(targets, NotificationType.JobRequest,
            job.IsUrgent ? "Demande urgente ⚡" : "Nouvelle demande de travaux",
            jobBody, $"/demandes/{job.Id}");

        return (await ProjectAsync(_db.JobRequests.Where(j => j.Id == job.Id), me)).Single();
    }

    /// <summary>GET /job-requests/mine — mes demandes, avec les artisans qui ont répondu.</summary>
    [HttpGet("mine")]
    public async Task<IEnumerable<JobRequestDto>> Mine() =>
        await ProjectAsync(_db.JobRequests.Where(j => j.ClientId == User.GetUserId())
            .OrderBy(j => j.Status).ThenByDescending(j => j.CreatedAt).Take(50), User.GetUserId());

    /// <summary>
    /// GET /job-requests/open — demandes ouvertes pour l'artisan connecté : ses métiers par défaut
    /// (tradeId pour un métier précis), ville facultative, urgentes d'abord.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpGet("open")]
    public async Task<IEnumerable<JobRequestDto>> Open([FromQuery] int? tradeId, [FromQuery] int? cityId, [FromQuery] bool urgent = false)
    {
        var me = User.GetUserId();
        var blocked = SocialRules.BlockedWith(_db, me);
        var q = _db.JobRequests.Where(j => j.Status == JobRequestStatus.Open && j.ClientId != me && !blocked.Contains(j.ClientId));
        if (tradeId is not null) q = q.Where(j => j.TradeId == tradeId);
        else
        {
            var myTrades = _db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == me).Select(t => t.TradeId);
            q = q.Where(j => myTrades.Contains(j.TradeId));
        }
        if (cityId is not null) q = q.Where(j => j.CityId == cityId);
        if (urgent) q = q.Where(j => j.IsUrgent);
        return await ProjectAsync(q.OrderByDescending(j => j.IsUrgent).ThenByDescending(j => j.CreatedAt).Take(50), me);
    }

    /// <summary>GET /job-requests/{id} — détail (auteur, artisans tant qu'elle est ouverte ou s'ils ont répondu).</summary>
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<JobRequestDto>> Get(Guid id)
    {
        var me = User.GetUserId();
        var job = await _db.JobRequests.Where(j => j.Id == id)
            .Select(j => new { j.ClientId, j.Status, Responded = j.Responses.Any(r => r.ArtisanId == me) })
            .FirstOrDefaultAsync();
        if (job is null) return NotFound();
        var isArtisan = User.IsInRole(Roles.Artisan);
        var allowed = job.ClientId == me || job.Responded || (isArtisan && job.Status == JobRequestStatus.Open);
        if (!allowed || await SocialRules.IsBlockedEitherWayAsync(_db, me, job.ClientId) && job.ClientId != me) return NotFound();
        return (await ProjectAsync(_db.JobRequests.Where(j => j.Id == id), me)).Single();
    }

    /// <summary>
    /// POST /job-requests/{id}/respond — l'artisan répond : la conversation avec le client est
    /// ouverte (ou retrouvée) et reçoit une carte « demande de travaux » suivie du message.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/respond")]
    public async Task<ActionResult<object>> Respond(Guid id, RespondJobRequestDto dto)
    {
        var me = User.GetUserId();
        var job = await _db.JobRequests.Include(j => j.Trade).FirstOrDefaultAsync(j => j.Id == id);
        if (job is null) return NotFound();
        if (job.ClientId == me) return BadRequest("Vous ne pouvez pas répondre à votre propre demande.");
        if (job.Status != JobRequestStatus.Open) return BadRequest("Cette demande n'est plus ouverte.");
        if (await SocialRules.IsBlockedEitherWayAsync(_db, me, job.ClientId)) return NotFound();

        var existing = await _db.JobRequestResponses.FirstOrDefaultAsync(r => r.JobRequestId == id && r.ArtisanId == me);
        if (existing is not null) return Ok(new { conversationId = existing.ConversationId, already = true });

        var conv = await _db.Conversations.FirstOrDefaultAsync(c => c.ClientId == job.ClientId && c.ArtisanId == me);
        if (conv is null)
        {
            conv = new Conversation { ClientId = job.ClientId, ArtisanId = me };
            _db.Conversations.Add(conv);
        }

        var now = DateTime.UtcNow;
        var card = new Message { ConversationId = conv.Id, SenderId = me, Body = "", AttachmentType = "job", AttachmentUrl = id.ToString(), SentAt = now };
        var text = new Message { ConversationId = conv.Id, SenderId = me, Body = dto.Message.Trim(), SentAt = now.AddMilliseconds(10) };
        _db.Messages.AddRange(card, text);
        conv.LastMessageAt = text.SentAt;
        _db.JobRequestResponses.Add(new JobRequestResponse { JobRequestId = id, ArtisanId = me, ConversationId = conv.Id });
        await _db.SaveChangesAsync();

        foreach (var m in new[] { card, text })
            await _chat.Clients.Group($"conv:{conv.Id}").SendAsync("ReceiveMessage",
                new MessageDto(m.Id, conv.Id, me, m.Body, m.SentAt, null, m.AttachmentUrl, m.AttachmentType));
        var name = (await _db.Users.FindAsync(me))!.FullName;
        await _notify.PushAsync(job.ClientId, NotificationType.JobRequest,
            "Réponse à votre demande", Loc.T("{0} ({1}) a répondu : {2}", name, Loc.T(job.Trade.Name), job.Title), $"/messages/{conv.Id}");

        return Ok(new { conversationId = conv.Id, already = false });
    }

    /// <summary>POST /job-requests/{id}/close — l'auteur clôture sa demande.</summary>
    [HttpPost("{id:guid}/close")]
    public async Task<IActionResult> Close(Guid id)
    {
        var job = await _db.JobRequests.FindAsync(id);
        if (job is null) return NotFound();
        if (job.ClientId != User.GetUserId()) return Forbid();
        if (job.Status != JobRequestStatus.Closed)
        {
            job.Status = JobRequestStatus.Closed;
            job.ClosedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    /// <summary>POST /job-requests/{id}/reopen — l'auteur rouvre une demande clôturée sans artisan retenu.</summary>
    [HttpPost("{id:guid}/reopen")]
    public async Task<IActionResult> Reopen(Guid id)
    {
        var job = await _db.JobRequests.FindAsync(id);
        if (job is null) return NotFound();
        if (job.ClientId != User.GetUserId()) return Forbid();
        if (job.Status == JobRequestStatus.Closed && job.AssignedArtisanId is null)
        {
            job.Status = JobRequestStatus.Open;
            job.ClosedAt = null;
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    private static bool IsUploadUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == "https" || u.Scheme == "http")
        && u.AbsolutePath.StartsWith("/uploads/", StringComparison.Ordinal);

    private async Task<List<JobRequestDto>> ProjectAsync(IQueryable<JobRequest> q, Guid me)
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
        }).ToListAsync();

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
