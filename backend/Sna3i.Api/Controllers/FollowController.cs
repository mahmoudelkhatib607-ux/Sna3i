using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>Abonnements : suivre / ne plus suivre un artisan, et lister ses abonnements.</summary>
[Authorize]
[ApiController]
[Route("artisans")]
public class FollowController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly NotificationService _notify;

    public FollowController(AppDbContext db, NotificationService notify)
    {
        _db = db;
        _notify = notify;
    }

    /// <summary>GET /artisans/suggestions — artisans à suivre (non suivis, hors moi).</summary>
    [HttpGet("suggestions")]
    public async Task<IEnumerable<ArtisanCardDto>> Suggestions()
    {
        var me = User.GetUserId();
        var followed = _db.Follows.Where(f => f.FollowerId == me).Select(f => f.ArtisanId);

        return await _db.ArtisanProfiles
            .Include(p => p.User).ThenInclude(u => u.City)
            .Include(p => p.ArtisanTrades).ThenInclude(at => at.Trade)
            .Where(p => p.UserId != me && !followed.Contains(p.UserId))
            .OrderByDescending(p => p.IsVerified).ThenByDescending(p => p.AverageRating)
            .Take(10)
            .Select(p => new ArtisanCardDto(
                p.UserId, p.User.FullName, p.User.AvatarUrl,
                p.User.City != null ? p.User.City.Name : null,
                p.ArtisanTrades.Select(at => at.Trade.Name).ToArray(),
                p.AverageRating, p.ReviewsCount, p.IsVerified, p.Availability))
            .ToListAsync();
    }

    /// <summary>GET /artisans/following — les artisans que je suis (= mes contacts).</summary>
    [HttpGet("following")]
    public async Task<IEnumerable<FollowDto>> Following()
    {
        var me = User.GetUserId();
        return await _db.Follows
            .Where(f => f.FollowerId == me)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => new FollowDto(
                f.ArtisanId,
                f.Artisan.FullName,
                f.Artisan.AvatarUrl,
                f.Artisan.City != null ? f.Artisan.City.Name : null))
            .ToListAsync();
    }

    /// <summary>POST /artisans/{artisanId}/follow — suivre un artisan (idempotent).</summary>
    [HttpPost("{artisanId:guid}/follow")]
    public async Task<IActionResult> Follow(Guid artisanId)
    {
        var me = User.GetUserId();
        if (me == artisanId) return BadRequest("Impossible de se suivre soi-même.");

        var artisan = await _db.Users.Include(u => u.ArtisanProfile)
            .FirstOrDefaultAsync(u => u.Id == artisanId);
        if (artisan?.ArtisanProfile is null) return NotFound("Artisan introuvable.");

        var exists = await _db.Follows.AnyAsync(f => f.FollowerId == me && f.ArtisanId == artisanId);
        if (!exists)
        {
            _db.Follows.Add(new Follow { FollowerId = me, ArtisanId = artisanId });
            await _db.SaveChangesAsync();

            var meName = (await _db.Users.FindAsync(me))!.FullName;
            await _notify.PushAsync(artisanId, NotificationType.Follow,
                "Nouvel abonné", Loc.T("{0} vous suit.", meName), $"/artisans/{artisanId}");
        }
        return NoContent();
    }

    /// <summary>DELETE /artisans/{artisanId}/follow — ne plus suivre (idempotent).</summary>
    [HttpDelete("{artisanId:guid}/follow")]
    public async Task<IActionResult> Unfollow(Guid artisanId)
    {
        var me = User.GetUserId();
        var follow = await _db.Follows
            .FirstOrDefaultAsync(f => f.FollowerId == me && f.ArtisanId == artisanId);
        if (follow is not null)
        {
            _db.Follows.Remove(follow);
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }
}
