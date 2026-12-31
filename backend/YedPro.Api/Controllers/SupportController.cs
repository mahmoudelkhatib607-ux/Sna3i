using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using YedPro.Application.Moderation.Queries;
using YedPro.Application.Support;

namespace YedPro.Api.Controllers;

/// <summary>« Contacter YedPro » : demandes d'aide et réponses de l'équipe.</summary>
[Authorize]
[ApiController]
[Route("support")]
public class SupportController : ApiControllerBase
{
    /// <summary>POST /support — demander de l'aide. Sans connexion (compte bloqué…), le nom et l'e-mail sont obligatoires.</summary>
    [AllowAnonymous]
    [HttpPost]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> Open(OpenSupportRequestDto dto) => OpenAsync(dto);

    private async Task<IActionResult> OpenAsync(OpenSupportRequestDto dto)
    {
        Guid? me = User.Identity?.IsAuthenticated == true ? CurrentUserId : null;
        var opened = await Dispatcher.Send(new OpenSupportRequestCommand(me, dto.Topic, dto.Message, dto.Name, dto.Email));
        return opened.IsSuccess ? NoContent() : ToActionResult(opened.Error);
    }

    /// <summary>GET /support/mine — mes demandes, avec les réponses.</summary>
    [HttpGet("mine")]
    public Task<ActionResult<IReadOnlyList<SupportRequestDto>>> Mine() => Send(new GetMySupportRequestsQuery(CurrentUserId));

    /// <summary>POST /support/{id}/messages — compléter ma demande.</summary>
    [HttpPost("{id:guid}/messages")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> Add(Guid id, SupportReplyDto dto) => SendNoContent(new AddToSupportRequestCommand(CurrentUserId, id, dto.Message));

    /// <summary>GET /admin/support — demandes vues par l'équipe, en attente d'abord.</summary>
    [Authorize(Roles = Roles.Staff)]
    [HttpGet("/admin/support")]
    public Task<ActionResult<AdminSupportPageDto>> All([FromQuery] SupportStatus? status = null, [FromQuery] int skip = 0, [FromQuery] int take = 20) =>
        Send(new GetSupportRequestsQuery(status, skip, take));

    [Authorize(Roles = Roles.Staff)]
    [HttpPost("/admin/support/{id:guid}/reply")]
    public Task<IActionResult> Answer(Guid id, SupportReplyDto dto) => SendNoContent(new AnswerSupportRequestCommand(CurrentUserId, id, dto.Message));

    [Authorize(Roles = Roles.Staff)]
    [HttpPost("/admin/support/{id:guid}/close")]
    public Task<IActionResult> Close(Guid id) => SendNoContent(new CloseSupportRequestCommand(id));
}
