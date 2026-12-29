using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Quotes.Commands;
using YedPro.Application.Quotes.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Devis : création dans une conversation, réponse du client, avancement des travaux, document PDF.</summary>
[Authorize]
[ApiController]
public class QuotesController : ApiControllerBase
{
    /// <summary>GET /conversations/{id}/quotes — devis d'une conversation.</summary>
    [HttpGet("conversations/{id:guid}/quotes")]
    public Task<ActionResult<IReadOnlyList<QuoteDto>>> ForConversation(Guid id) =>
        Send(new GetConversationQuotesQuery(CurrentUserId, id));

    /// <summary>
    /// POST /conversations/{id}/quotes — l'artisan crée un devis : lignes (quantité × prix unitaire HT),
    /// TVA, validité, acompte, conditions. Rattaché à la demande de travaux de la conversation s'il y en a une.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("conversations/{id:guid}/quotes")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<QuoteDto>> Create(Guid id, CreateQuoteDto dto) =>
        Send(new CreateQuoteCommand(CurrentUserId, id, dto.Title, dto.Lines, dto.VatRate,
            dto.ValidDays, dto.DepositPercent, dto.Notes, dto.JobRequestId));

    /// <summary>GET /quotes/{quoteId} — devis complet (parties et coordonnées) pour le PDF.</summary>
    [HttpGet("quotes/{quoteId:guid}")]
    public Task<ActionResult<QuoteDocumentDto>> Document(Guid quoteId) =>
        Send(new GetQuoteDocumentQuery(CurrentUserId, quoteId));

    /// <summary>PUT /quotes/{quoteId} — le client accepte ou refuse (impossible d'accepter un devis expiré).</summary>
    [HttpPut("quotes/{quoteId:guid}")]
    public Task<IActionResult> Respond(Guid quoteId, RespondQuoteDto dto) =>
        SendNoContent(new RespondToQuoteCommand(CurrentUserId, quoteId, dto.Accept));

    /// <summary>
    /// PUT /quotes/{quoteId}/progress — l'artisan fait avancer un devis accepté :
    /// travaux en cours (3) puis terminés (4). À la fin, le client est invité à laisser un avis vérifié.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPut("quotes/{quoteId:guid}/progress")]
    public Task<IActionResult> Progress(Guid quoteId, QuoteProgressDto dto) =>
        SendNoContent(new AdvanceQuoteCommand(CurrentUserId, quoteId, dto.Status));
}
