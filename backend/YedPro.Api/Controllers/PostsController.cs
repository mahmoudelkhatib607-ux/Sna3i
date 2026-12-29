using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Social;
using YedPro.Application.Social.Commands;
using YedPro.Application.Social.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Publications : fil d'actualité, lien permanent, publication et partage, médias, réactions,
/// commentaires, masquage et enregistrements.
/// </summary>
[ApiController]
[Route("posts")]
public class PostsController(FileStorageService storage) : ApiControllerBase
{
    /// <summary>Utilisateur connecté, ou null pour un visiteur anonyme (endpoints publics).</summary>
    private Guid? ViewerId => User.Identity?.IsAuthenticated == true ? CurrentUserId : null;

    /// <summary>GET /posts — fil d'actualité filtrable par métier, ville et hashtag (hors publications masquées).</summary>
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<PostDto>>> Feed(
        [FromQuery] int? tradeId, [FromQuery] int? cityId,
        [FromQuery] int page = 1, [FromQuery] int size = 20, [FromQuery] string? governorate = null,
        [FromQuery] string? hashtag = null) =>
        Send(new GetFeedQuery(ViewerId, tradeId, cityId, governorate, page, size, hashtag));

    /// <summary>GET /posts/{id} — une publication (lien permanent).</summary>
    [HttpGet("{id:guid}")]
    public Task<ActionResult<PostDto>> Get(Guid id) => Send(new GetPostQuery(ViewerId, id));

    /// <summary>GET /posts/saved — mes publications enregistrées (les plus récentes d'abord).</summary>
    [Authorize]
    [HttpGet("saved")]
    public Task<ActionResult<IReadOnlyList<PostDto>>> Saved([FromQuery] int page = 1, [FromQuery] int size = 20) =>
        Send(new GetSavedPostsQuery(CurrentUserId, page, size));

    /// <summary>POST /posts — publier une réalisation (artisan uniquement).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<PostCreatedDto>> Create(CreatePostDto dto) =>
        Send(new PublishPostCommand(CurrentUserId, dto.Description, dto.TradeId, dto.CityId, dto.Background, dto.PhotoUrls));

    /// <summary>POST /posts/{id}/share — partager une publication sur son propre fil (artisan).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/share")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<PostShareResultDto>> Share(Guid id, SharePostDto dto) =>
        Send(new SharePostCommand(CurrentUserId, id, dto.Description));

    /// <summary>POST /posts/{id}/photos — téléverser des photos sur une publication existante.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/photos")]
    [EnableRateLimiting(RateLimits.Uploads)]
    [RequestSizeLimit(120 * 1024 * 1024)]
    public async Task<ActionResult<PostPhotosAddedDto>> UploadPhotos(Guid id, List<IFormFile> files, CancellationToken ct)
    {
        // Droits vérifiés avant d'enregistrer les fichiers (pas de fichier orphelin).
        var allowed = await Dispatcher.Send(new CheckPostAuthorQuery(CurrentUserId, id), HttpContext.RequestAborted);
        if (allowed.IsFailure) return ToActionResult(allowed.Error);
        if (files is null || files.Count == 0) return ToActionResult(SocialErrors.NoPhotoFile);

        IReadOnlyList<string> urls;
        try
        {
            urls = await storage.SaveManyAsync(files, ct);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
        return await Send(new AddPostPhotosCommand(CurrentUserId, id, urls));
    }

    /// <summary>DELETE /posts/{id} — l'auteur supprime sa publication.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpDelete("{id:guid}")]
    public Task<IActionResult> Delete(Guid id) => SendNoContent(new DeletePostCommand(CurrentUserId, id));

    /// <summary>POST /posts/{id}/like — basculer le « J'aime » (compatibilité).</summary>
    [Authorize]
    [HttpPost("{id:guid}/like")]
    public Task<IActionResult> ToggleLike(Guid id) =>
        SendReaction(new ReactToPostCommand(CurrentUserId, id, ReactionIntent.ToggleLike));

    /// <summary>POST /posts/{id}/react — choisir une réaction (la même une 2e fois = retirer).</summary>
    [Authorize]
    [HttpPost("{id:guid}/react")]
    public Task<IActionResult> React(Guid id, ReactDto dto) =>
        SendReaction(new ReactToPostCommand(CurrentUserId, id, ReactionIntent.Choose, dto.Reaction));

    /// <summary>DELETE /posts/{id}/react — retirer sa réaction.</summary>
    [Authorize]
    [HttpDelete("{id:guid}/react")]
    public Task<IActionResult> Unreact(Guid id) =>
        SendReaction(new ReactToPostCommand(CurrentUserId, id, ReactionIntent.Remove));

    /// <summary>
    /// Réaction enregistrée, puis les 3 réactions principales lues après l'enregistrement
    /// (elles comptent la réaction qui vient de changer).
    /// </summary>
    private async Task<IActionResult> SendReaction(ReactToPostCommand command)
    {
        var reacted = await Dispatcher.Send(command);
        if (reacted.IsFailure) return ToActionResult(reacted.Error);

        var top = await Dispatcher.Send(new GetPostTopReactionsQuery(command.PostId), HttpContext.RequestAborted);
        if (top.IsFailure) return ToActionResult(top.Error);

        var outcome = reacted.Value;
        return Ok(new ReactionResultDto(outcome.LikesCount, outcome.MyReaction is not null, outcome.MyReaction, top.Value));
    }

    /// <summary>POST /posts/{id}/hide — masquer une publication de mon fil (persistant).</summary>
    [Authorize]
    [HttpPost("{id:guid}/hide")]
    public Task<IActionResult> Hide(Guid id) => SendNoContent(new HidePostCommand(CurrentUserId, id));

    /// <summary>DELETE /posts/{id}/hide — annuler le masquage.</summary>
    [Authorize]
    [HttpDelete("{id:guid}/hide")]
    public Task<IActionResult> Unhide(Guid id) => SendNoContent(new UnhidePostCommand(CurrentUserId, id));

    /// <summary>POST /posts/{id}/save — enregistrer une publication.</summary>
    [Authorize]
    [HttpPost("{id:guid}/save")]
    public Task<IActionResult> Save(Guid id) => SendNoContent(new SavePostCommand(CurrentUserId, id));

    /// <summary>DELETE /posts/{id}/save — retirer des enregistrements.</summary>
    [Authorize]
    [HttpDelete("{id:guid}/save")]
    public Task<IActionResult> Unsave(Guid id) => SendNoContent(new UnsavePostCommand(CurrentUserId, id));

    /// <summary>GET /posts/{id}/comments — commentaires, du plus ancien au plus récent.</summary>
    [HttpGet("{id:guid}/comments")]
    public Task<ActionResult<IReadOnlyList<CommentDto>>> Comments(Guid id) =>
        Send(new GetPostCommentsQuery(ViewerId, id));

    /// <summary>POST /posts/{id}/comments — commenter ou répondre (l'auteur, la personne à qui l'on répond et les @mentions sont prévenus).</summary>
    [Authorize]
    [HttpPost("{id:guid}/comments")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<CommentDto>> AddComment(Guid id, CreateCommentDto dto) =>
        Send(new CommentOnPostCommand(CurrentUserId, id, dto.Body, dto.ReplyToId));

    /// <summary>DELETE /posts/{postId}/comments/{commentId} — l'auteur du commentaire ou de la publication.</summary>
    [Authorize]
    [HttpDelete("{postId:guid}/comments/{commentId:guid}")]
    public Task<IActionResult> DeleteComment(Guid postId, Guid commentId) =>
        SendNoContent(new DeleteCommentCommand(CurrentUserId, postId, commentId, User.IsInRole(Roles.Admin)));
}
