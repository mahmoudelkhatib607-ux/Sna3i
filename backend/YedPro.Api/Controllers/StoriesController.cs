using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Social.Commands;
using YedPro.Application.Social.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Stories éphémères (24 h) : liste, création à partir d'un média déjà téléversé ou envoyé avec la requête.</summary>
[ApiController]
[Route("stories")]
public class StoriesController(FileStorageService storage) : ApiControllerBase
{
    /// <summary>GET /stories — stories non expirées, regroupables côté client.</summary>
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<StoryDto>>> List() =>
        Send(new GetActiveStoriesQuery(User.Identity?.IsAuthenticated == true ? CurrentUserId : null));

    /// <summary>POST /stories — créer une story (JSON avec mediaUrl déjà uploadée).</summary>
    [Authorize]
    [HttpPost]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<StoryDto>> Create(CreateStoryDto dto) =>
        Send(new PublishStoryCommand(CurrentUserId, dto.MediaUrl, dto.Caption));

    /// <summary>POST /stories/upload — upload image + création story en une requête.</summary>
    [Authorize]
    [HttpPost("upload")]
    [EnableRateLimiting(RateLimits.Uploads)]
    [RequestSizeLimit(8 * 1024 * 1024)]
    public async Task<ActionResult<StoryDto>> Upload(IFormFile file, [FromForm] string? caption, CancellationToken ct)
    {
        if (file is null) return BadRequest("Fichier manquant.");

        string url;
        try
        {
            url = await storage.SaveAsync(file, ct);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
        return await Send(new PublishStoryCommand(CurrentUserId, url, caption));
    }
}
