using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>Back-office minimal (CDC §4.10). Réservé au rôle Admin.</summary>
[Authorize(Roles = Roles.Admin)]
[ApiController]
[Route("admin")]
public class AdminController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly NotificationService _notify;

    public AdminController(AppDbContext db, UserManager<ApplicationUser> users, NotificationService notify)
    {
        _db = db;
        _users = users;
        _notify = notify;
    }

    /// <summary>File d'attente de vérification : artisans non encore vérifiés.</summary>
    [HttpGet("artisans/pending")]
    public async Task<IEnumerable<ArtisanCardDto>> Pending() =>
        await _db.ArtisanProfiles.Where(p => !p.IsVerified)
            .Include(p => p.User).ThenInclude(u => u.City)
            .Include(p => p.ArtisanTrades).ThenInclude(at => at.Trade)
            .Select(p => new ArtisanCardDto(
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                p.User.City != null ? p.User.City.Name : null,
                p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability))
            .ToListAsync();

    /// <summary>
    /// GET /admin/verifications — artisans non vérifiés ayant déposé des pièces ou confirmé leur
    /// téléphone, les plus complets d'abord.
    /// </summary>
    [HttpGet("verifications")]
    public async Task<IEnumerable<VerificationQueueItemDto>> Verifications()
    {
        var rows = await _db.ArtisanProfiles
            .Where(p => !p.IsVerified && (p.User.PhoneNumberConfirmed || _db.VerificationDocuments.Any(d => d.UserId == p.UserId)))
            .Select(p => new
            {
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                City = p.User.City != null ? p.User.City.Name : null,
                Trades = p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.User.PhoneNumber, p.User.PhoneNumberConfirmed, p.User.CreatedAt
            })
            .Take(200).ToListAsync();
        var ids = rows.Select(r => r.UserId).ToList();
        var docs = await _db.VerificationDocuments.Where(d => ids.Contains(d.UserId))
            .OrderBy(d => d.Type).ThenByDescending(d => d.UploadedAt).ToListAsync();
        return rows
            .Select(r => new VerificationQueueItemDto(r.UserId, r.FullName, r.AvatarUrl, r.City, r.Trades,
                r.PhoneNumber, r.PhoneNumberConfirmed, r.CreatedAt,
                docs.Where(d => d.UserId == r.UserId).Select(d => new VerificationDocumentDto(
                    d.Id, d.Type, d.Status, d.OriginalName, d.ContentType, d.Size, d.UploadedAt, d.ReviewNote)).ToList()))
            .OrderByDescending(x => x.Documents.Count(d => d.Status == DocumentStatus.Pending) + (x.PhoneConfirmed ? 1 : 0))
            .ThenBy(x => x.CreatedAt)
            .ToList();
    }

    /// <summary>POST /admin/artisans/{id}/reject — refuser la vérification (pièces refusées, motif notifié).</summary>
    [HttpPost("artisans/{id:guid}/reject")]
    public async Task<IActionResult> RejectVerification(Guid id, RejectVerificationDto dto)
    {
        if (!await _db.ArtisanProfiles.AnyAsync(p => p.UserId == id)) return NotFound();
        var note = string.IsNullOrWhiteSpace(dto.Note) ? "Pièces illisibles ou incomplètes." : dto.Note.Trim();
        var now = DateTime.UtcNow;
        await _db.VerificationDocuments.Where(d => d.UserId == id && d.Status == DocumentStatus.Pending)
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.Status, DocumentStatus.Rejected)
                .SetProperty(d => d.ReviewNote, note).SetProperty(d => d.ReviewedAt, now));
        await _notify.PushAsync(id, NotificationType.Verification,
            "Vérification refusée", Loc.T("{0} Vous pouvez déposer de nouvelles pièces.", Loc.T(note)), "/verification");
        return NoContent();
    }

    /// <summary>POST /admin/artisans/{id}/verify — attribuer le badge "vérifié" (les pièces en attente sont validées).</summary>
    [HttpPost("artisans/{id:guid}/verify")]
    public async Task<IActionResult> Verify(Guid id)
    {
        var p = await _db.ArtisanProfiles.FindAsync(id);
        if (p is null) return NotFound();
        p.IsVerified = true;
        p.VerifiedAt = DateTime.UtcNow;
        var now = DateTime.UtcNow;
        await _db.VerificationDocuments.Where(d => d.UserId == id && d.Status == DocumentStatus.Pending)
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.Status, DocumentStatus.Approved).SetProperty(d => d.ReviewedAt, now));
        await _db.SaveChangesAsync();
        await _notify.PushAsync(id, NotificationType.Verification,
            "Profil vérifié ✅", "Votre profil est désormais vérifié.", $"/artisans/{id}");
        return NoContent();
    }

    /// <summary>Contenus signalés : avis à modérer.</summary>
    [HttpGet("reviews/reported")]
    public async Task<IEnumerable<object>> ReportedReviews() =>
        await _db.Reviews.Where(r => r.IsReported && !r.IsHidden)
            .Include(r => r.Client)
            .Select(r => new { r.Id, r.ArtisanId, Client = r.Client.FullName, r.Rating, r.Comment, r.CreatedAt })
            .ToListAsync();

    [HttpPost("reviews/{id:guid}/hide")]
    public async Task<IActionResult> HideReview(Guid id)
    {
        var r = await _db.Reviews.FindAsync(id);
        if (r is null) return NotFound();
        r.IsHidden = true;
        await _db.SaveChangesAsync();
        // Un avis masqué ne compte plus dans la note ni dans le nombre d'avis.
        await ReviewStats.RecomputeAsync(_db, r.ArtisanId);
        return NoContent();
    }

    /// <summary>GET /admin/reports — signalements ouverts (publications, commentaires, utilisateurs).</summary>
    [HttpGet("reports")]
    public async Task<IEnumerable<ReportAdminDto>> Reports()
    {
        var open = await _db.Reports.Where(r => r.Status == ReportStatus.Open)
            .OrderByDescending(r => r.CreatedAt).Take(200)
            .Select(r => new { r.Id, r.TargetType, r.TargetId, r.Reason, r.Details, r.CreatedAt, r.ReporterId, ReporterName = r.Reporter.FullName })
            .ToListAsync();
        if (open.Count == 0) return Array.Empty<ReportAdminDto>();

        var ids = open.Select(r => r.TargetId).Distinct().ToList();
        var posts = await _db.Posts.Where(p => ids.Contains(p.Id))
            .Select(p => new { p.Id, p.AuthorId, Name = p.Author.FullName, Text = p.Description }).ToDictionaryAsync(p => p.Id);
        var comments = await _db.PostComments.Where(c => ids.Contains(c.Id))
            .Select(c => new { c.Id, AuthorId = c.UserId, Name = c.User.FullName, Text = c.Body }).ToDictionaryAsync(c => c.Id);
        var users = await _db.Users.Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, u.FullName }).ToDictionaryAsync(u => u.Id);
        var counts = open.GroupBy(r => (r.TargetType, r.TargetId)).ToDictionary(g => g.Key, g => g.Count());

        static string? Cut(string? s) => s is null ? null : (s = SocialRules.Plain(s)).Length > 200 ? s[..200] + "…" : s;

        return open.Select(r =>
        {
            (Guid? uid, string? uname, string? text) target = r.TargetType switch
            {
                ReportTargetType.Post when posts.TryGetValue(r.TargetId, out var p) => (p.AuthorId, p.Name, Cut(p.Text)),
                ReportTargetType.Comment when comments.TryGetValue(r.TargetId, out var c) => (c.AuthorId, c.Name, Cut(c.Text)),
                ReportTargetType.User when users.TryGetValue(r.TargetId, out var u) => (u.Id, u.FullName, null),
                _ => (null, null, "(contenu déjà supprimé)")
            };
            return new ReportAdminDto(r.Id, r.TargetType, r.TargetId, r.Reason, r.Details, r.CreatedAt,
                r.ReporterId, r.ReporterName, target.uid, target.uname, target.text, counts[(r.TargetType, r.TargetId)]);
        });
    }

    /// <summary>
    /// POST /admin/reports/{id}/resolve — action : dismiss (rejeter), delete (supprimer le contenu)
    /// ou suspend (suspendre l'auteur). S'applique à tous les signalements ouverts sur la même cible.
    /// </summary>
    [HttpPost("reports/{id:guid}/resolve")]
    public async Task<IActionResult> ResolveReport(Guid id, ResolveReportDto dto)
    {
        var report = await _db.Reports.FindAsync(id);
        if (report is null) return NotFound();

        Guid? authorId = report.TargetType switch
        {
            ReportTargetType.Post => await _db.Posts.Where(p => p.Id == report.TargetId).Select(p => (Guid?)p.AuthorId).FirstOrDefaultAsync(),
            ReportTargetType.Comment => await _db.PostComments.Where(c => c.Id == report.TargetId).Select(c => (Guid?)c.UserId).FirstOrDefaultAsync(),
            _ => report.TargetId
        };

        var status = ReportStatus.Resolved;
        switch (dto.Action)
        {
            case "dismiss":
                status = ReportStatus.Dismissed;
                break;
            case "delete" when report.TargetType == ReportTargetType.Post:
                var post = await _db.Posts.FindAsync(report.TargetId);
                if (post is not null) await PostProjection.DeleteAsync(_db, post);
                break;
            case "delete" when report.TargetType == ReportTargetType.Comment:
                var comment = await _db.PostComments.Include(c => c.Post).FirstOrDefaultAsync(c => c.Id == report.TargetId);
                if (comment is not null)
                {
                    comment.Post.CommentsCount = Math.Max(0, comment.Post.CommentsCount - 1);
                    _db.PostComments.Remove(comment);
                    await _db.SaveChangesAsync();
                }
                break;
            case "suspend":
                if (authorId is null) return BadRequest("Auteur introuvable.");
                var user = await _users.FindByIdAsync(authorId.Value.ToString());
                if (user is null) return NotFound();
                if (await _users.IsInRoleAsync(user, Roles.Admin)) return BadRequest("Impossible de suspendre un administrateur.");
                await _users.SetLockoutEnabledAsync(user, true);
                await _users.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
                break;
            default:
                return BadRequest("Action inconnue.");
        }

        var now = DateTime.UtcNow;
        await _db.Reports
            .Where(r => r.Status == ReportStatus.Open && r.TargetType == report.TargetType && r.TargetId == report.TargetId)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, status).SetProperty(r => r.ResolvedAt, now));
        return NoContent();
    }

    /// <summary>Suspendre un compte (verrouillage Identity).</summary>
    [HttpPost("users/{id:guid}/suspend")]
    public async Task<IActionResult> Suspend(Guid id)
    {
        var u = await _users.FindByIdAsync(id.ToString());
        if (u is null) return NotFound();
        await _users.SetLockoutEnabledAsync(u, true);
        await _users.SetLockoutEndDateAsync(u, DateTimeOffset.MaxValue);
        return NoContent();
    }

    /// <summary>Tableau de bord : statistiques de base.</summary>
    [HttpGet("stats")]
    public async Task<object> Stats() => new
    {
        users = await _db.Users.CountAsync(),
        artisans = await _db.ArtisanProfiles.CountAsync(),
        verified = await _db.ArtisanProfiles.CountAsync(p => p.IsVerified),
        posts = await _db.Posts.CountAsync(),
        conversations = await _db.Conversations.CountAsync(),
        quotes = await _db.Quotes.CountAsync(),
        acceptedQuotes = await _db.Quotes.CountAsync(q => q.Status == QuoteStatus.Accepted),
        reviews = await _db.Reviews.CountAsync(),
        openReports = await _db.Reports.CountAsync(r => r.Status == ReportStatus.Open),
        pendingVerifications = await _db.ArtisanProfiles.CountAsync(p => !p.IsVerified
            && _db.VerificationDocuments.Any(d => d.UserId == p.UserId && d.Status == DocumentStatus.Pending)),
        openJobRequests = await _db.JobRequests.CountAsync(j => j.Status == JobRequestStatus.Open),
        upcomingAppointments = await _db.Appointments.CountAsync(a => a.Status == AppointmentStatus.Confirmed && a.StartAt > DateTime.UtcNow)
    };
}
