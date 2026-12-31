using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Moderation.Commands;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Back-office (CDC §4.10), pour l'équipe : un modérateur traite les contenus, les signalements et les badges ; suspendre un
/// compte, voir la liste des comptes et l'historique restent réservés à l'administrateur. Chaque décision est gardée.
/// </summary>
[Authorize(Roles = Roles.Staff)]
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
        SendNoContent(new RejectArtisanVerificationCommand(CurrentUserId, id, dto.Note));

    /// <summary>POST /admin/artisans/{id}/verify — attribuer le badge "vérifié" (les pièces en attente sont validées).</summary>
    [HttpPost("artisans/{id:guid}/verify")]
    public Task<IActionResult> Verify(Guid id) =>
        SendNoContent(new VerifyArtisanCommand(CurrentUserId, id));

    /// <summary>Contenus signalés : avis à modérer.</summary>
    [HttpGet("reviews/reported")]
    public Task<ActionResult<IReadOnlyList<ReportedReviewDto>>> ReportedReviews() =>
        Send(new GetReportedReviewsQuery());

    /// <summary>POST /admin/reviews/{id}/hide — masquer un avis (il ne compte plus dans la note de l'artisan).</summary>
    [HttpPost("reviews/{id:guid}/hide")]
    public Task<IActionResult> HideReview(Guid id) =>
        SendNoContent(new HideReviewCommand(CurrentUserId, id));

    /// <summary>GET /admin/reports — signalements ouverts (publications, commentaires, utilisateurs).</summary>
    [HttpGet("reports")]
    public Task<ActionResult<IReadOnlyList<ReportAdminDto>>> Reports() =>
        Send(new GetOpenReportsQuery());

    /// <summary>
    /// POST /admin/reports/{id}/resolve — action : dismiss (rejeter), delete (supprimer le contenu)
    /// ou suspend (suspendre l'auteur). S'applique à tous les signalements ouverts sur la même cible.
    /// </summary>
    [HttpPost("reports/{id:guid}/resolve")]
    public async Task<IActionResult> ResolveReport(Guid id, ResolveReportDto dto) =>
        dto.Action == "suspend" && !User.IsInRole(Roles.Admin)
            ? Forbid()
            : await SendNoContent(new ResolveReportCommand(CurrentUserId, id, dto.Action, dto.Reason, dto.Days));

    /// <summary>GET /admin/users — comptes, avec recherche, filtres et tri ; par pages.</summary>
    [Authorize(Roles = Roles.Admin)]
    [HttpGet("users")]
    public Task<ActionResult<AdminUsersPageDto>> Users([FromQuery] AdminUsersFilter filter,
        [FromQuery] int skip = 0, [FromQuery] int take = 30) =>
        Send(new GetAdminUsersQuery(filter, skip, take));

    /// <summary>Suspendre un compte, avec un motif, pour 1, 7 ou 30 jours ou sans fin. Impossible pour soi-même et pour un autre administrateur.</summary>
    [Authorize(Roles = Roles.Admin)]
    [HttpPost("users/{id:guid}/suspend")]
    public Task<IActionResult> Suspend(Guid id, SuspendUserDto dto) =>
        SendNoContent(new SuspendUserCommand(CurrentUserId, id, dto.Reason, dto.Days));

    /// <summary>Réactiver un compte suspendu.</summary>
    [Authorize(Roles = Roles.Admin)]
    [HttpPost("users/{id:guid}/reactivate")]
    public Task<IActionResult> Reactivate(Guid id) =>
        SendNoContent(new ReactivateUserCommand(CurrentUserId, id));

    /// <summary>GET /admin/users/{id} — fiche complète : contenus, signalements reçus, avis, devis et décisions déjà prises.</summary>
    [HttpGet("users/{id:guid}")]
    public Task<ActionResult<AdminUserSheetDto>> UserSheet(Guid id) =>
        Send(new GetAdminUserSheetQuery(id));

    /// <summary>Avertir un utilisateur : il reçoit le motif en notification.</summary>
    [HttpPost("users/{id:guid}/warn")]
    public Task<IActionResult> Warn(Guid id, AdminReasonDto dto) =>
        SendNoContent(new WarnUserCommand(CurrentUserId, id, dto.Reason));

    /// <summary>GET /admin/listings — toutes les annonces, signalées d'abord ; filtres et recherche ; par pages.</summary>
    [HttpGet("listings")]
    public Task<ActionResult<AdminListingsPageDto>> Listings([FromQuery] string? q, [FromQuery] int? category = null,
        [FromQuery] AdminListingState state = AdminListingState.All, [FromQuery] string? governorate = null,
        [FromQuery] int skip = 0, [FromQuery] int take = 30) =>
        Send(new GetAdminListingsQuery(q, category, state, governorate, skip, take));

    /// <summary>Retirer une annonce de la marketplace, avec un motif envoyé au vendeur.</summary>
    [HttpPost("listings/{id:guid}/withdraw")]
    public Task<IActionResult> WithdrawListing(Guid id, AdminReasonDto dto) =>
        SendNoContent(new WithdrawListingCommand(CurrentUserId, id, dto.Reason));

    /// <summary>Remettre en ligne une annonce retirée.</summary>
    [HttpPost("listings/{id:guid}/restore")]
    public Task<IActionResult> RestoreListing(Guid id) =>
        SendNoContent(new RestoreListingCommand(CurrentUserId, id));

    /// <summary>GET /admin/actions — historique : qui a fait quoi, et quand. Lecture seule.</summary>
    [Authorize(Roles = Roles.Admin)]
    [HttpGet("actions")]
    public Task<ActionResult<AdminActionsPageDto>> Actions([FromQuery] string? q, [FromQuery] Guid? adminId = null,
        [FromQuery] AdminActionGroup group = AdminActionGroup.All, [FromQuery] int skip = 0, [FromQuery] int take = 30) =>
        Send(new GetAdminActionsQuery(q, adminId, group, skip, take));

    /// <summary>GET /admin/dashboard?days=7|30|365 — chiffres, carte des gouvernorats, courbe et métiers demandés.</summary>
    [HttpGet("dashboard")]
    public Task<ActionResult<AdminDashboardDto>> Dashboard([FromQuery] int days = 30) =>
        Send(new GetAdminDashboardQuery(days));

    /// <summary>Tableau de bord : statistiques de base.</summary>
    [HttpGet("stats")]
    public Task<ActionResult<AdminStatsDto>> Stats() =>
        Send(new GetAdminStatsQuery());
}
