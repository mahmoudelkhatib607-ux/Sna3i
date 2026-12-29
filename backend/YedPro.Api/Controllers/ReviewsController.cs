using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Reviews.Commands;

namespace YedPro.Api.Controllers;

/// <summary>Avis vérifiés : dépôt (après un devis accepté) et signalement d'un avis abusif.</summary>
[ApiController]
[Route("")]
public class ReviewsController : ApiControllerBase
{
    /// <summary>POST /artisans/{id}/reviews — avis vérifié : uniquement après un devis accepté (1 par artisan).</summary>
    [Authorize]
    [HttpPost("artisans/{id:guid}/reviews")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<ReviewDto>> Create(Guid id, CreateReviewDto dto) =>
        Send(new SubmitReviewCommand(CurrentUserId, id, dto.Rating, dto.Comment));

    /// <summary>POST /reviews/{id}/report — signaler un avis abusif.</summary>
    [Authorize]
    [HttpPost("reviews/{id:guid}/report")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> Report(Guid id) =>
        SendNoContent(new ReportReviewCommand(CurrentUserId, id));
}
