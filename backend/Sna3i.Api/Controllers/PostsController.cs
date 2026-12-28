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
[Route("posts")]
public class PostsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly FileStorageService _files;
    private readonly NotificationService _notify;

    public PostsController(AppDbContext db, FileStorageService files, NotificationService notify)
    {
        _db = db;
        _files = files;
        _notify = notify;
    }

    private Guid? MeOrNull() =>
        User.Identity?.IsAuthenticated == true ? User.GetUserId() : null;

    private IQueryable<Post> Visible(Guid? me) => PostProjection.Visible(_db, me);
    private Task<List<PostDto>> ToDtosAsync(IQueryable<Post> q, Guid? me) => PostProjection.ToDtosAsync(_db, q, me);
    private Task<Dictionary<Guid, ReactionType[]>> TopReactionsAsync(IList<Guid> ids) => PostProjection.TopReactionsAsync(_db, ids);

    /// <summary>GET /posts — fil d'actualité filtrable par métier et ville (hors publications masquées).</summary>
    [HttpGet]
    public async Task<IEnumerable<PostDto>> Feed(
        [FromQuery] int? tradeId, [FromQuery] int? cityId,
        [FromQuery] int page = 1, [FromQuery] int size = 20)
    {
        var me = MeOrNull();
        size = Math.Clamp(size, 1, 50);
        var query = Visible(me);
        if (me is not null)
            query = query.Where(p => !_db.HiddenPosts.Any(h => h.PostId == p.Id && h.UserId == me));
        if (tradeId is not null) query = query.Where(p => p.TradeId == tradeId);
        if (cityId is not null) query = query.Where(p => p.CityId == cityId);

        return await ToDtosAsync(query
            .OrderByDescending(p => p.CreatedAt)
            .Skip((Math.Max(page, 1) - 1) * size).Take(size), me);
    }

    /// <summary>GET /posts/{id} — une publication (lien permanent).</summary>
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PostDto>> Get(Guid id)
    {
        var me = MeOrNull();
        var list = await ToDtosAsync(Visible(me).Where(p => p.Id == id), me);
        return list.Count == 0 ? NotFound() : list[0];
    }

    /// <summary>GET /posts/saved — mes publications enregistrées (les plus récentes d'abord).</summary>
    [Authorize]
    [HttpGet("saved")]
    public async Task<IEnumerable<PostDto>> Saved([FromQuery] int page = 1, [FromQuery] int size = 20)
    {
        var me = User.GetUserId();
        size = Math.Clamp(size, 1, 50);
        var ids = await _db.SavedPosts.Where(s => s.UserId == me)
            .OrderByDescending(s => s.CreatedAt)
            .Skip((Math.Max(page, 1) - 1) * size).Take(size)
            .Select(s => s.PostId).ToListAsync();
        var dtos = await ToDtosAsync(Visible(me).Where(p => ids.Contains(p.Id)), me);
        return dtos.OrderBy(d => ids.IndexOf(d.Id));
    }

    /// <summary>POST /posts — publier une réalisation (artisan uniquement).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost]
    public async Task<ActionResult<PostDto>> Create(CreatePostDto dto)
    {
        var me = User.GetUserId();
        var post = new Post
        {
            AuthorId = me,
            Description = dto.Description,
            TradeId = dto.TradeId,
            CityId = dto.CityId,
            Background = dto.Background
        };
        if (dto.PhotoUrls is { Length: > 0 })
            for (var i = 0; i < dto.PhotoUrls.Length; i++)
                post.Photos.Add(new PostPhoto { Url = dto.PhotoUrls[i], SortOrder = i });

        _db.Posts.Add(post);
        await _db.SaveChangesAsync();

        var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync();
        await SocialRules.NotifyMentionsAsync(_db, _notify, me, name, dto.Description,
            "dans une publication", $"/publications/{post.Id}");
        return Ok(new { post.Id });
    }

    /// <summary>POST /posts/{id}/share — partager une publication sur son propre fil (artisan).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/share")]
    public async Task<ActionResult<object>> Share(Guid id, SharePostDto dto)
    {
        var me = User.GetUserId();
        var source = await Visible(me).FirstOrDefaultAsync(p => p.Id == id);
        if (source is null) return NotFound();

        // Partager un partage = partager l'original.
        var original = source.SharedPostId is { } oid ? await _db.Posts.FindAsync(oid) ?? source : source;
        var text = (dto.Description ?? "").Trim();
        if (text.Length > 5000) return BadRequest("Texte trop long.");

        var share = new Post
        {
            AuthorId = me,
            Description = text,
            TradeId = original.TradeId,
            CityId = original.CityId,
            SharedPostId = original.Id
        };
        _db.Posts.Add(share);
        original.SharesCount++;
        await _db.SaveChangesAsync();

        var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync();
        if (original.AuthorId != me && !await SocialRules.IsBlockedEitherWayAsync(_db, me, original.AuthorId))
            await _notify.PushAsync(original.AuthorId, NotificationType.Social,
                Loc.T("{0} a partagé votre publication", name), null, $"/publications/{share.Id}");
        await SocialRules.NotifyMentionsAsync(_db, _notify, me, name, text,
            Loc.T("dans une publication"), $"/publications/{share.Id}");
        return Ok(new { share.Id, original.SharesCount });
    }

    /// <summary>POST /posts/{id}/photos — téléverser des photos sur une publication existante.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/photos")]
    [RequestSizeLimit(120 * 1024 * 1024)]
    public async Task<ActionResult<object>> UploadPhotos(Guid id, List<IFormFile> files, CancellationToken ct)
    {
        var post = await _db.Posts.Include(p => p.Photos).FirstOrDefaultAsync(p => p.Id == id);
        if (post is null) return NotFound();
        if (post.AuthorId != User.GetUserId()) return Forbid();
        if (files is null || files.Count == 0) return BadRequest("Aucun fichier.");

        try
        {
            var start = post.Photos.Count;
            var urls = await _files.SaveManyAsync(files, ct);
            for (var i = 0; i < urls.Count; i++)
                post.Photos.Add(new PostPhoto { Url = urls[i], SortOrder = start + i });
            await _db.SaveChangesAsync();
            return Ok(new { urls });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [Authorize(Roles = Roles.Artisan)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var post = await _db.Posts.FindAsync(id);
        if (post is null) return NotFound();
        if (post.AuthorId != User.GetUserId()) return Forbid();

        await PostProjection.DeleteAsync(_db, post);
        return NoContent();
    }

    /// <summary>POST /posts/{id}/like — basculer le « J'aime » (compatibilité).</summary>
    [Authorize]
    [HttpPost("{id:guid}/like")]
    public async Task<IActionResult> ToggleLike(Guid id)
    {
        var me = User.GetUserId();
        var existing = await _db.PostLikes.FindAsync(id, me);
        return await SetReaction(id, me, existing is null ? ReactionType.Like : null);
    }

    /// <summary>POST /posts/{id}/react — choisir une réaction (la même une 2e fois = retirer).</summary>
    [Authorize]
    [HttpPost("{id:guid}/react")]
    public async Task<IActionResult> React(Guid id, ReactDto dto)
    {
        if (!Enum.IsDefined(dto.Reaction)) return BadRequest("Réaction inconnue.");
        var me = User.GetUserId();
        var existing = await _db.PostLikes.FindAsync(id, me);
        return await SetReaction(id, me, existing?.Reaction == dto.Reaction ? null : dto.Reaction);
    }

    /// <summary>DELETE /posts/{id}/react — retirer sa réaction.</summary>
    [Authorize]
    [HttpDelete("{id:guid}/react")]
    public Task<IActionResult> Unreact(Guid id) => SetReaction(id, User.GetUserId(), null);

    private async Task<IActionResult> SetReaction(Guid id, Guid me, ReactionType? reaction)
    {
        var post = await Visible(me).FirstOrDefaultAsync(p => p.Id == id);
        if (post is null) return NotFound();

        var like = await _db.PostLikes.FindAsync(id, me);
        var isNew = false;
        if (reaction is null)
        {
            if (like is not null)
            {
                _db.PostLikes.Remove(like);
                post.LikesCount = Math.Max(0, post.LikesCount - 1);
            }
        }
        else if (like is null)
        {
            _db.PostLikes.Add(new PostLike { PostId = id, UserId = me, Reaction = reaction.Value });
            post.LikesCount++;
            isNew = true;
        }
        else like.Reaction = reaction.Value;
        await _db.SaveChangesAsync();

        if (isNew && post.AuthorId != me)
        {
            var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync();
            await _notify.PushAsync(post.AuthorId, NotificationType.Social,
                Loc.T("{0} a réagi à votre publication", name), ReactionLabel(reaction!.Value), $"/publications/{id}");
        }

        var top = await TopReactionsAsync(new[] { id });
        return Ok(new
        {
            post.LikesCount,
            liked = reaction is not null,
            myReaction = reaction,
            topReactions = top.TryGetValue(id, out var t) ? t : Array.Empty<ReactionType>()
        });
    }

    private static LocText ReactionLabel(ReactionType r) => r switch
    {
        ReactionType.Love => "J'adore",
        ReactionType.Bravo => "Bravo",
        ReactionType.Haha => "Haha",
        ReactionType.Wow => "Wouah",
        ReactionType.Sad => "Triste",
        _ => "J'aime"
    };

    /// <summary>POST /posts/{id}/hide — masquer une publication de mon fil (persistant).</summary>
    [Authorize]
    [HttpPost("{id:guid}/hide")]
    public async Task<IActionResult> Hide(Guid id)
    {
        var me = User.GetUserId();
        if (!await _db.Posts.AnyAsync(p => p.Id == id)) return NotFound();
        if (await _db.HiddenPosts.FindAsync(me, id) is null)
        {
            _db.HiddenPosts.Add(new HiddenPost { UserId = me, PostId = id });
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    /// <summary>DELETE /posts/{id}/hide — annuler le masquage.</summary>
    [Authorize]
    [HttpDelete("{id:guid}/hide")]
    public async Task<IActionResult> Unhide(Guid id)
    {
        var me = User.GetUserId();
        await _db.HiddenPosts.Where(h => h.UserId == me && h.PostId == id).ExecuteDeleteAsync();
        return NoContent();
    }

    /// <summary>POST /posts/{id}/save — enregistrer une publication.</summary>
    [Authorize]
    [HttpPost("{id:guid}/save")]
    public async Task<IActionResult> Save(Guid id)
    {
        var me = User.GetUserId();
        if (!await Visible(me).AnyAsync(p => p.Id == id)) return NotFound();
        if (await _db.SavedPosts.FindAsync(me, id) is null)
        {
            _db.SavedPosts.Add(new SavedPost { UserId = me, PostId = id });
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    /// <summary>DELETE /posts/{id}/save — retirer des enregistrements.</summary>
    [Authorize]
    [HttpDelete("{id:guid}/save")]
    public async Task<IActionResult> Unsave(Guid id)
    {
        var me = User.GetUserId();
        await _db.SavedPosts.Where(s => s.UserId == me && s.PostId == id).ExecuteDeleteAsync();
        return NoContent();
    }

    [HttpGet("{id:guid}/comments")]
    public async Task<IEnumerable<CommentDto>> Comments(Guid id)
    {
        var me = MeOrNull();
        var q = _db.PostComments.Where(c => c.PostId == id);
        if (me is { } m)
        {
            var blocked = SocialRules.BlockedWith(_db, m);
            q = q.Where(c => !blocked.Contains(c.UserId));
        }
        return await q.OrderBy(c => c.CreatedAt)
            .Select(c => new CommentDto(c.Id, c.UserId, c.User.FullName, c.Body, c.CreatedAt)
            {
                UserAvatarUrl = c.User.AvatarUrl
            })
            .ToListAsync();
    }

    [Authorize]
    [HttpPost("{id:guid}/comments")]
    public async Task<ActionResult<CommentDto>> AddComment(Guid id, CreateCommentDto dto)
    {
        var me = User.GetUserId();
        var post = await Visible(me).FirstOrDefaultAsync(p => p.Id == id);
        if (post is null) return NotFound();
        var body = dto.Body.Trim();
        if (body.Length == 0) return BadRequest("Commentaire vide.");
        if (body.Length > 2000) return BadRequest("Commentaire trop long.");

        var c = new PostComment { PostId = id, UserId = me, Body = body };
        _db.PostComments.Add(c);
        post.CommentsCount++;
        await _db.SaveChangesAsync();

        var user = await _db.Users.Where(u => u.Id == me).Select(u => new { u.FullName, u.AvatarUrl }).FirstAsync();
        var link = $"/publications/{id}";
        if (post.AuthorId != me && !SocialRules.ParseMentions(body).Contains(post.AuthorId))
            await _notify.PushAsync(post.AuthorId, NotificationType.Social,
                Loc.T("{0} a commenté votre publication", user.FullName), Excerpt(SocialRules.Plain(body)), link);
        await SocialRules.NotifyMentionsAsync(_db, _notify, me, user.FullName, body, Loc.T("dans un commentaire"), link);

        return new CommentDto(c.Id, me, user.FullName, c.Body, c.CreatedAt) { UserAvatarUrl = user.AvatarUrl };
    }

    /// <summary>DELETE /posts/{postId}/comments/{commentId} — l'auteur du commentaire ou de la publication.</summary>
    [Authorize]
    [HttpDelete("{postId:guid}/comments/{commentId:guid}")]
    public async Task<IActionResult> DeleteComment(Guid postId, Guid commentId)
    {
        var me = User.GetUserId();
        var c = await _db.PostComments.Include(x => x.Post).FirstOrDefaultAsync(x => x.Id == commentId && x.PostId == postId);
        if (c is null) return NotFound();
        if (c.UserId != me && c.Post.AuthorId != me && !User.IsInRole(Roles.Admin)) return Forbid();
        _db.PostComments.Remove(c);
        c.Post.CommentsCount = Math.Max(0, c.Post.CommentsCount - 1);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static string Excerpt(string s) => s.Length > 90 ? s[..90] + "…" : s;
}
