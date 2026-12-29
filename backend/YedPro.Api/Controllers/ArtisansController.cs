using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Artisans.Commands;
using YedPro.Application.Artisans.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Artisans : recherche, profil public, modification du profil, photo, tableau de bord, portfolio avant/après.</summary>
[ApiController]
[Route("artisans")]
public class ArtisansController(FileStorageService storage) : ApiControllerBase
{
    /// <summary>
    /// GET /artisans — recherche filtrée (métier, délégation ou gouvernorat, dispo, urgence, mieux notés).
    /// Avec lat/lng : distance depuis cette position (à l'échelle de la ville), rayon facultatif,
    /// tri du plus proche au plus loin. skip/take pour paginer (take = 0 : tout).
    /// </summary>
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<ArtisanCardDto>>> Search(
        [FromQuery] int? tradeId, [FromQuery] int? cityId,
        [FromQuery] Availability? availability, [FromQuery] bool topRated = false,
        [FromQuery] string? q = null, [FromQuery] bool urgent = false,
        [FromQuery] double? lat = null, [FromQuery] double? lng = null, [FromQuery] double? radiusKm = null,
        [FromQuery] int skip = 0, [FromQuery] int take = 0, [FromQuery] string? governorate = null) =>
        Send(new SearchArtisansQuery(ViewerId, tradeId, cityId, governorate, availability, topRated, q, urgent,
            lat, lng, radiusKm, skip, take));

    /// <summary>GET /artisans/{id} — profil + portfolio + avis. La visite est comptée (une par visiteur et par jour).</summary>
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ArtisanDetailDto>> Detail(Guid id)
    {
        var me = ViewerId;
        var detail = await Dispatcher.Send(new GetArtisanDetailQuery(me, id), HttpContext.RequestAborted);
        if (detail.IsFailure) return ToActionResult(detail.Error);

        // L'artisan qui consulte son propre profil ne compte pas comme visiteur.
        if (me != id)
            await Dispatcher.Send(new RecordProfileViewCommand(id, me, me is null ? AnonymousFingerprint() : null));
        return Ok(detail.Value);
    }

    /// <summary>PUT /artisans/{id} — l'artisan met à jour son propre profil.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPut("{id:guid}")]
    public Task<IActionResult> Update(Guid id, UpdateArtisanProfileDto dto) =>
        SendNoContent(new UpdateArtisanProfileCommand(CurrentUserId, id, dto.Bio, dto.YearsExperience, dto.CityId,
            dto.Availability, dto.TradeIds, dto.AcceptsUrgent));

    /// <summary>
    /// POST /artisans/me/avatar — téléverser la photo de profil. Le compte est vérifié avant d'enregistrer
    /// le fichier (pas de fichier orphelin), puis la commande retient l'adresse du fichier.
    /// </summary>
    [Authorize]
    [HttpPost("me/avatar")]
    [EnableRateLimiting(RateLimits.Uploads)]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<ActionResult<object>> UploadAvatar(IFormFile file, CancellationToken ct)
    {
        if (file is null) return BadRequest("Fichier manquant (champ 'file').");
        var me = CurrentUserId;
        var account = await Dispatcher.Send(new EnsureAccountExistsQuery(me), ct);
        if (account.IsFailure) return ToActionResult(account.Error);

        string url;
        try
        {
            url = await storage.SaveAsync(file, ct);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }

        var changed = await Dispatcher.Send(new ChangeAvatarCommand(me, url));
        return changed.IsSuccess ? Ok(new { avatarUrl = url }) : ToActionResult(changed.Error);
    }

    /// <summary>GET /artisans/me/dashboard?days=30 — statistiques de l'artisan sur la période (et la précédente).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpGet("me/dashboard")]
    public Task<ActionResult<DashboardDto>> Dashboard([FromQuery] int days = 30) =>
        Send(new GetArtisanDashboardQuery(CurrentUserId, days));

    // ---------------- Portfolio avant / après ----------------

    /// <summary>POST /artisans/me/before-after — ajouter une réalisation (deux photos déjà téléversées).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("me/before-after")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<PortfolioItemDto>> AddBeforeAfter(CreatePortfolioItemDto dto) =>
        Send(new AddPortfolioItemCommand(CurrentUserId, dto.Title, dto.Description, dto.BeforeUrl, dto.AfterUrl, dto.MoreBefore, dto.MoreAfter));

    /// <summary>DELETE /artisans/me/before-after/{itemId}.</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpDelete("me/before-after/{itemId:guid}")]
    public Task<IActionResult> DeleteBeforeAfter(Guid itemId) =>
        SendNoContent(new RemovePortfolioItemCommand(CurrentUserId, itemId));

    /// <summary>Utilisateur connecté, ou null pour un visiteur anonyme.</summary>
    private Guid? ViewerId => User.Identity?.IsAuthenticated == true ? CurrentUserId : null;

    /// <summary>Empreinte d'un visiteur anonyme (IP + navigateur), hachée par le domaine avant d'être enregistrée.</summary>
    private string AnonymousFingerprint() =>
        $"{HttpContext.Connection.RemoteIpAddress}|{Request.Headers.UserAgent}";
}
