using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

[ApiController]
[Route("stories")]
public class StoriesController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly FileStorageService _files;

    public StoriesController(AppDbContext db, FileStorageService files)
    {
        _db = db;
        _files = files;
    }

    /// <summary>GET /stories — stories non expirées, regroupables côté client.</summary>
    [HttpGet]
    public async Task<IEnumerable<StoryDto>> List()
    {
        var now = DateTime.UtcNow;
        var query = _db.Stories.Where(s => s.ExpiresAt > now);
        if (User.Identity?.IsAuthenticated == true)
        {
            var blocked = SocialRules.BlockedWith(_db, User.GetUserId());
            query = query.Where(s => !blocked.Contains(s.AuthorId));
        }
        return await query
            .OrderByDescending(s => s.CreatedAt)
            .Select(s => new StoryDto(
                s.Id, s.AuthorId, s.Author.FullName, s.Author.AvatarUrl,
                s.MediaUrl, s.Caption, s.CreatedAt, s.ExpiresAt))
            .ToListAsync();
    }

    /// <summary>POST /stories — créer une story (JSON avec mediaUrl déjà uploadée).</summary>
    [Authorize]
    [HttpPost]
    public async Task<ActionResult<StoryDto>> Create(CreateStoryDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.MediaUrl))
            return BadRequest("MediaUrl requis.");

        var me = User.GetUserId();
        var story = new Story
        {
            AuthorId = me,
            MediaUrl = dto.MediaUrl,
            Caption = dto.Caption,
            CreatedAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddHours(24)
        };
        _db.Stories.Add(story);
        await _db.SaveChangesAsync();

        var user = await _db.Users.FindAsync(me);
        return Ok(new StoryDto(
            story.Id, me, user!.FullName, user.AvatarUrl,
            story.MediaUrl, story.Caption, story.CreatedAt, story.ExpiresAt));
    }

    /// <summary>POST /stories/upload — upload image + création story en une requête.</summary>
    [Authorize]
    [HttpPost("upload")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    public async Task<ActionResult<StoryDto>> Upload(IFormFile file, [FromForm] string? caption, CancellationToken ct)
    {
        if (file is null) return BadRequest("Fichier manquant.");
        var me = User.GetUserId();
        try
        {
            var url = await _files.SaveAsync(file, ct);
            var story = new Story
            {
                AuthorId = me,
                MediaUrl = url,
                Caption = caption,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddHours(24)
            };
            _db.Stories.Add(story);
            await _db.SaveChangesAsync();
            var user = await _db.Users.FindAsync(me);
            return Ok(new StoryDto(
                story.Id, me, user!.FullName, user.AvatarUrl,
                story.MediaUrl, story.Caption, story.CreatedAt, story.ExpiresAt));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }
}
