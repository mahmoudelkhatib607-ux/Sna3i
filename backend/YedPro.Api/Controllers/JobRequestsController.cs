using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.JobRequests.Commands;
using YedPro.Application.JobRequests.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Demandes de travaux : le client décrit son besoin (métier, ville, photos, urgence) ;
/// les artisans du métier sont notifiés et répondent, ce qui ouvre la conversation
/// où ils pourront envoyer un devis rattaché à la demande.
/// </summary>
[Authorize]
[ApiController]
[Route("job-requests")]
public class JobRequestsController : ApiControllerBase
{
    /// <summary>POST /job-requests — publier une demande ; notifie les artisans du métier (ville puis gouvernorat).</summary>
    [HttpPost]
    [EnableRateLimiting(RateLimits.Content)]
    public async Task<ActionResult<JobRequestDto>> Create(CreateJobRequestDto dto)
    {
        var published = await Dispatcher.Send(new PublishJobRequestCommand(CurrentUserId, dto.TradeId, dto.CityId,
            dto.Title, dto.Description, dto.Budget, dto.IsUrgent, dto.PreferredDate, dto.PhotoUrls));
        if (published.IsFailure) return ToActionResult(published.Error);
        return await Send(new GetJobRequestQuery(CurrentUserId, published.Value, User.IsInRole(Roles.Artisan)));
    }

    /// <summary>GET /job-requests/mine — mes demandes, avec les artisans qui ont répondu.</summary>
    [HttpGet("mine")]
    public Task<ActionResult<IReadOnlyList<JobRequestDto>>> Mine() =>
        Send(new GetMyJobRequestsQuery(CurrentUserId));

    /// <summary>
    /// GET /job-requests/open — demandes ouvertes pour l'artisan connecté : ses métiers par défaut
    /// (tradeId pour un métier précis), ville facultative, urgentes d'abord.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpGet("open")]
    public Task<ActionResult<IReadOnlyList<JobRequestDto>>> Open([FromQuery] int? tradeId, [FromQuery] int? cityId,
        [FromQuery] bool urgent = false, [FromQuery] string? governorate = null) =>
        Send(new GetOpenJobRequestsQuery(CurrentUserId, tradeId, cityId, governorate, urgent));

    /// <summary>GET /job-requests/nearby — demandes de ses métiers et de son gouvernorat, pour le fil de l'artisan.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpGet("nearby")]
    public Task<ActionResult<IReadOnlyList<JobRequestDto>>> Nearby() => Send(new GetNearbyJobRequestsQuery(CurrentUserId));

    /// <summary>GET /job-requests/{id} — détail (auteur, artisans tant qu'elle est ouverte ou s'ils ont répondu).</summary>
    [HttpGet("{id:guid}")]
    public Task<ActionResult<JobRequestDto>> Get(Guid id) =>
        Send(new GetJobRequestQuery(CurrentUserId, id, User.IsInRole(Roles.Artisan)));

    /// <summary>
    /// POST /job-requests/{id}/respond — l'artisan répond : la conversation avec le client est
    /// ouverte (ou retrouvée) et reçoit une carte « demande de travaux » suivie du message.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/respond")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<JobResponseResult>> Respond(Guid id, RespondJobRequestDto dto) =>
        Send(new RespondToJobRequestCommand(CurrentUserId, id, dto.Message));

    /// <summary>POST /job-requests/{id}/close — l'auteur clôture sa demande.</summary>
    [HttpPost("{id:guid}/close")]
    public Task<IActionResult> Close(Guid id) =>
        SendNoContent(new CloseJobRequestCommand(CurrentUserId, id));

    /// <summary>POST /job-requests/{id}/reopen — l'auteur rouvre une demande clôturée sans artisan retenu.</summary>
    [HttpPost("{id:guid}/reopen")]
    public Task<IActionResult> Reopen(Guid id) =>
        SendNoContent(new ReopenJobRequestCommand(CurrentUserId, id));
}
