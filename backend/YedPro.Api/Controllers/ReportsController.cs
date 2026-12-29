using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Moderation.Commands;

namespace YedPro.Api.Controllers;

/// <summary>Signalements (publication, commentaire, utilisateur) — traités dans le back-office.</summary>
[Authorize]
[ApiController]
[Route("reports")]
public class ReportsController : ApiControllerBase
{
    /// <summary>POST /reports — signaler un contenu ou une personne (un doublon encore ouvert est ignoré).</summary>
    [HttpPost]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> Create(CreateReportDto dto) =>
        SendNoContent(new FileReportCommand(CurrentUserId, dto.TargetType, dto.TargetId, dto.Reason, dto.Details));
}
