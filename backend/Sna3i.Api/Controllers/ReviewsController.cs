using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

[ApiController]
[Route("")]
public class ReviewsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly NotificationService _notify;
    public ReviewsController(AppDbContext db, NotificationService notify)
    {
        _db = db;
        _notify = notify;
    }

    /// <summary>
    /// Devis ouvrant droit à un avis vérifié : devis de cet artisan au client, accepté
    /// (ou travaux en cours / terminés). Le plus avancé d'abord.
    /// </summary>
    public static Task<Guid?> EligibleQuoteAsync(AppDbContext db, Guid clientId, Guid artisanId) =>
        db.Quotes
            .Where(q => q.ArtisanId == artisanId && q.Conversation.ClientId == clientId
                        && (q.Status == QuoteStatus.Accepted || q.Status == QuoteStatus.InProgress || q.Status == QuoteStatus.Completed))
            .OrderByDescending(q => q.Status == QuoteStatus.Completed).ThenByDescending(q => q.CreatedAt)
            .Select(q => (Guid?)q.Id)
            .FirstOrDefaultAsync();

    /// <summary>POST /artisans/{id}/reviews — avis vérifié : uniquement après un devis accepté (1 par artisan).</summary>
    [Authorize]
    [HttpPost("artisans/{id:guid}/reviews")]
    public async Task<ActionResult<ReviewDto>> Create(Guid id, CreateReviewDto dto)
    {
        var me = User.GetUserId();
        if (me == id) return BadRequest("Un artisan ne peut pas se noter lui-même.");

        var profile = await _db.ArtisanProfiles.FindAsync(id);
        if (profile is null) return NotFound("Artisan introuvable.");

        if (await _db.Reviews.AnyAsync(r => r.ArtisanId == id && r.ClientId == me))
            return Conflict("Vous avez déjà laissé un avis pour cet artisan.");

        var quoteId = await EligibleQuoteAsync(_db, me, id);
        if (quoteId is null)
            return StatusCode(StatusCodes.Status403Forbidden,
                "Vous pourrez laisser un avis après avoir accepté un devis de cet artisan.");

        var review = new Review
        {
            ArtisanId = id,
            ClientId = me,
            Rating = dto.Rating,
            Comment = dto.Comment,
            IsVerified = true,
            QuoteId = quoteId
        };
        _db.Reviews.Add(review);

        // Recalcul de la note moyenne mise en cache.
        await _db.SaveChangesAsync();
        var stats = await _db.Reviews.Where(r => r.ArtisanId == id && !r.IsHidden)
            .GroupBy(r => 1)
            .Select(g => new { Avg = g.Average(r => (double)r.Rating), Count = g.Count() })
            .FirstAsync();
        profile.AverageRating = Math.Round(stats.Avg, 2);
        profile.ReviewsCount = stats.Count;
        await _db.SaveChangesAsync();

        await _notify.PushAsync(id, NotificationType.Review, "Nouvel avis",
            $"Note : {dto.Rating}/5", $"/artisans/{id}");

        var name = (await _db.Users.FindAsync(me))!.FullName;
        return new ReviewDto(review.Id, me, name, review.Rating, review.Comment, review.CreatedAt) { IsVerified = true };
    }

    /// <summary>POST /reviews/{id}/report — signaler un avis abusif.</summary>
    [Authorize]
    [HttpPost("reviews/{id:guid}/report")]
    public async Task<IActionResult> Report(Guid id)
    {
        var review = await _db.Reviews.FindAsync(id);
        if (review is null) return NotFound();
        review.IsReported = true;
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
