using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Moderation.Commands;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Back-office minimal (CDC §4.10). Réservé au rôle Admin.</summary>
[Authorize(Roles = Roles.Admin)]
[ApiController]
[Route("admin")]
public class AdminController : ApiControllerBase
{
    /// <summary>File d'attente de vérification : artisans non encore vérifiés.</summary>
    [HttpGet("artisans/pending")]
    public Task<ActionResult<IReadOnlyList<ArtisanCardDto>>> Pending() =>
        Send(new GetPendingArtisansQuery());

    /// <summary>
    /// GET /admin/verifications — artisans non vérifiés ayant déposé des pièces ou confirmé leur
    /// téléphone, les plus complets d'abord.
    /// </summary>
    [HttpGet("verifications")]
    public Task<ActionResult<IReadOnlyList<VerificationQueueItemDto>>> Verifications() =>
        Send(new GetVerificationQueueQuery());

    /// <summary>POST /admin/artisans/{id}/reject — refuser la vérification (pièces refusées, motif notifié).</summary>
    [HttpPost("artisans/{id:guid}/reject")]
    public Task<IActionResult> RejectVerification(Guid id, RejectVerificationDto dto) =>
        SendNoContent(new RejectArtisanVerificationCommand(id, dto.Note));

    /// <summary>POST /admin/artisans/{id}/verify — attribuer le badge "vérifié" (les pièces en attente sont validées).</summary>
    [HttpPost("artisans/{id:guid}/verify")]
    public Task<IActionResult> Verify(Guid id) =>
        SendNoContent(new VerifyArtisanCommand(id));

    /// <summary>Contenus signalés : avis à modérer.</summary>
    [HttpGet("reviews/reported")]
    public Task<ActionResult<IReadOnlyList<ReportedReviewDto>>> ReportedReviews() =>
        Send(new GetReportedReviewsQuery());

    /// <summary>POST /admin/reviews/{id}/hide — masquer un avis (il ne compte plus dans la note de l'artisan).</summary>
    [HttpPost("reviews/{id:guid}/hide")]
    public Task<IActionResult> HideReview(Guid id) =>
        SendNoContent(new HideReviewCommand(id));

    /// <summary>GET /admin/reports — signalements ouverts (publications, commentaires, utilisateurs).</summary>
    [HttpGet("reports")]
    public Task<ActionResult<IReadOnlyList<ReportAdminDto>>> Reports() =>
        Send(new GetOpenReportsQuery());

    /// <summary>
    /// POST /admin/reports/{id}/resolve — action : dismiss (rejeter), delete (supprimer le contenu)
    /// ou suspend (suspendre l'auteur). S'applique à tous les signalements ouverts sur la même cible.
    /// </summary>
    [HttpPost("reports/{id:guid}/resolve")]
    public Task<IActionResult> ResolveReport(Guid id, ResolveReportDto dto) =>
        SendNoContent(new ResolveReportCommand(id, dto.Action));

    /// <summary>Suspendre un compte (verrouillage Identity).</summary>
    [HttpPost("users/{id:guid}/suspend")]
    public Task<IActionResult> Suspend(Guid id) =>
        SendNoContent(new SuspendUserCommand(id));

    /// <summary>Tableau de bord : statistiques de base.</summary>
    [HttpGet("stats")]
    public Task<ActionResult<AdminStatsDto>> Stats() =>
        Send(new GetAdminStatsQuery());
}
