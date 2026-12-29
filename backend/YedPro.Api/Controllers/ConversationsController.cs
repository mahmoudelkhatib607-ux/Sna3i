using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Messaging.Commands;
using YedPro.Application.Messaging.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Messagerie : conversations client ↔ artisan et leurs messages (les devis sont dans QuotesController).</summary>
[Authorize]
[ApiController]
[Route("conversations")]
public class ConversationsController : ApiControllerBase
{
    /// <summary>GET /conversations — mes conversations (client ou artisan).</summary>
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<ConversationDto>>> Mine() =>
        Send(new GetMyConversationsQuery(CurrentUserId));

    /// <summary>POST /conversations — ouvrir (ou retrouver) une conversation avec un artisan.</summary>
    [HttpPost]
    [EnableRateLimiting(RateLimits.Messages)]
    public Task<ActionResult<ConversationDto>> Start(StartConversationDto dto) =>
        Send(new StartConversationCommand(CurrentUserId, dto.ArtisanId));

    /// <summary>
    /// GET /conversations/{id}/messages?before={messageId}&amp;take=50 — historique paginé
    /// (les plus récents ; « before » charge les plus anciens). Ordre chronologique.
    /// Marque les messages reçus comme lus.
    /// </summary>
    [HttpGet("{id:guid}/messages")]
    public async Task<ActionResult<IReadOnlyList<MessageDto>>> Messages(Guid id, [FromQuery] Guid? before, [FromQuery] int take = 50)
    {
        // Ouverture de la conversation (page la plus récente) : accusés de lecture d'abord.
        if (before is null)
        {
            var read = await Dispatcher.Send(new MarkConversationReadCommand(CurrentUserId, id));
            if (read.IsFailure) return ToActionResult(read.Error);
        }
        return await Send(new GetConversationMessagesQuery(CurrentUserId, id, before, take));
    }

    /// <summary>POST /conversations/{id}/read — message arrivé alors que la conversation est ouverte : marqué lu.</summary>
    [HttpPost("{id:guid}/read")]
    public Task<IActionResult> Read(Guid id) => SendNoContent(new MarkConversationReadCommand(CurrentUserId, id));

    /// <summary>POST /conversations/{id}/messages — envoyer un message (persisté + diffusé).</summary>
    [HttpPost("{id:guid}/messages")]
    [EnableRateLimiting(RateLimits.Messages)]
    public Task<ActionResult<MessageDto>> SendMessage(Guid id, SendMessageDto dto) =>
        Send(new SendMessageCommand(CurrentUserId, id, dto.Body, dto.AttachmentUrl, dto.AttachmentType));
}
