using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Social.Commands;
using YedPro.Application.Social.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Abonnements : suivre / ne plus suivre un artisan, et lister ses abonnements.</summary>
[Authorize]
[ApiController]
[Route("artisans")]
public class FollowController : ApiControllerBase
{
    /// <summary>GET /artisans/suggestions — artisans à suivre (non suivis, hors moi).</summary>
    [HttpGet("suggestions")]
    public Task<ActionResult<IReadOnlyList<ArtisanCardDto>>> Suggestions() =>
        Send(new GetArtisanSuggestionsQuery(CurrentUserId));

    /// <summary>GET /artisans/following — les artisans que je suis (= mes contacts).</summary>
    [HttpGet("following")]
    public Task<ActionResult<IReadOnlyList<FollowDto>>> Following() =>
        Send(new GetFollowedArtisansQuery(CurrentUserId));

    /// <summary>POST /artisans/{artisanId}/follow — suivre un artisan (idempotent).</summary>
    [HttpPost("{artisanId:guid}/follow")]
    public Task<IActionResult> Follow(Guid artisanId) =>
        SendNoContent(new FollowArtisanCommand(CurrentUserId, artisanId));

    /// <summary>DELETE /artisans/{artisanId}/follow — ne plus suivre (idempotent).</summary>
    [HttpDelete("{artisanId:guid}/follow")]
    public Task<IActionResult> Unfollow(Guid artisanId) =>
        SendNoContent(new UnfollowArtisanCommand(CurrentUserId, artisanId));
}
