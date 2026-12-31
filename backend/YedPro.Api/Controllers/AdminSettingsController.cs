using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using YedPro.Application.Catalog.Commands;
using YedPro.Application.Catalog.Queries;
using YedPro.Application.Moderation.Commands;
using YedPro.Application.Moderation.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Réglages du back-office : messages à tous, métiers, catégories, équipe, mots interdits, mises en avant et exports.
/// Réservé aux administrateurs (un modérateur n'y a pas accès).
/// </summary>
[Authorize(Roles = Roles.Admin)]
[ApiController]
[Route("admin")]
public class AdminSettingsController : ApiControllerBase
{
    // ---------- Message à tous ----------

    [HttpGet("broadcasts")]
    public Task<ActionResult<IReadOnlyList<BroadcastDto>>> Broadcasts() => Send(new GetBroadcastsQuery());

    /// <summary>GET /admin/broadcasts/audience — combien de personnes recevraient le message.</summary>
    [HttpGet("broadcasts/audience")]
    public Task<ActionResult<AudienceDto>> Audience([FromQuery] string? role, [FromQuery] int? tradeId, [FromQuery] string? governorate) =>
        Send(new CountAudienceQuery(CurrentUserId, new BroadcastAudience(role, tradeId, governorate)));

    [HttpPost("broadcasts")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<AudienceDto>> SendBroadcast(SendBroadcastDto dto) =>
        Send(new SendBroadcastCommand(CurrentUserId, dto.Title, dto.Body, dto.TitleAr, dto.BodyAr,
            new BroadcastAudience(Empty(dto.Role), dto.TradeId, Empty(dto.Governorate))));

    // ---------- Métiers et catégories ----------

    [HttpGet("trades")]
    public Task<ActionResult<IReadOnlyList<AdminCatalogItemDto>>> Trades() => Send(new GetAdminTradesQuery());

    [HttpPost("trades")]
    public Task<ActionResult<int>> AddTrade(SaveCatalogItemDto dto) => Send(new AddTradeCommand(CurrentUserId, dto.Name, dto.NameAr));

    [HttpPut("trades/{id:int}")]
    public Task<IActionResult> ChangeTrade(int id, SaveCatalogItemDto dto) =>
        SendNoContent(new ChangeTradeCommand(CurrentUserId, id, dto.Name, dto.NameAr, dto.IsArchived));

    /// <summary>Supprimer un métier que personne n'utilise (sinon : le masquer).</summary>
    [HttpDelete("trades/{id:int}")]
    public Task<IActionResult> RemoveTrade(int id) => SendNoContent(new RemoveTradeCommand(CurrentUserId, id));

    [HttpGet("categories")]
    public Task<ActionResult<IReadOnlyList<AdminCatalogItemDto>>> Categories() => Send(new GetAdminCategoriesQuery());

    [HttpPost("categories")]
    public Task<ActionResult<int>> AddCategory(SaveCatalogItemDto dto) =>
        Send(new AddCategoryCommand(CurrentUserId, dto.Name, dto.NameAr, dto.Icon));

    [HttpPut("categories/{id:int}")]
    public Task<IActionResult> ChangeCategory(int id, SaveCatalogItemDto dto) =>
        SendNoContent(new ChangeCategoryCommand(CurrentUserId, id, dto.Name, dto.NameAr, dto.Icon, dto.IsArchived));

    /// <summary>Supprimer une catégorie sans annonce (sinon : la masquer).</summary>
    [HttpDelete("categories/{id:int}")]
    public Task<IActionResult> RemoveCategory(int id) => SendNoContent(new RemoveCategoryCommand(CurrentUserId, id));

    // ---------- Équipe ----------

    [HttpGet("team")]
    public Task<ActionResult<IReadOnlyList<StaffMemberDto>>> Team() => Send(new GetStaffQuery());

    /// <summary>POST /admin/team — donner l'accès à un compte existant (role : Moderator ou Admin).</summary>
    [HttpPost("team")]
    public Task<IActionResult> AddStaff(AddStaffDto dto) => SendNoContent(new AddStaffCommand(CurrentUserId, dto.Email, dto.Role));

    [HttpDelete("team/{id:guid}")]
    public Task<IActionResult> RemoveStaff(Guid id) => SendNoContent(new RemoveStaffCommand(CurrentUserId, id));

    // ---------- Mots interdits ----------

    [HttpGet("words")]
    public Task<ActionResult<IReadOnlyList<BannedWordDto>>> Words() => Send(new GetBannedWordsQuery());

    [HttpPost("words")]
    public Task<IActionResult> AddWord(AddBannedWordDto dto) => SendNoContent(new AddBannedWordCommand(CurrentUserId, dto.Text, dto.Kind));

    [HttpDelete("words/{id:int}")]
    public Task<IActionResult> RemoveWord(int id) => SendNoContent(new RemoveBannedWordCommand(CurrentUserId, id));

    // ---------- Artisans mis en avant ----------

    /// <summary>POST /admin/artisans/{id}/feature — mettre en avant 7, 30 ou 90 jours.</summary>
    [HttpPost("artisans/{id:guid}/feature")]
    public Task<IActionResult> Feature(Guid id, FeatureArtisanDto dto) => SendNoContent(new FeatureArtisanCommand(CurrentUserId, id, dto.Days));

    [HttpDelete("artisans/{id:guid}/feature")]
    public Task<IActionResult> StopFeaturing(Guid id) => SendNoContent(new StopFeaturingArtisanCommand(CurrentUserId, id));

    // ---------- Exports ----------

    /// <summary>GET /admin/exports/{users|quotes|listings} — fichier Excel. Comptes : mêmes filtres que la liste. Noté dans l'historique.</summary>
    [HttpGet("exports/{kind}")]
    public async Task<IActionResult> Export(string kind, [FromQuery] AdminUsersFilter filter)
    {
        if (!Enum.TryParse<ExportKind>(kind, ignoreCase: true, out var what) || int.TryParse(kind, out _)) return NotFound();
        var file = await Dispatcher.Send(new ExportDataCommand(CurrentUserId, what, filter));
        if (file.IsFailure) return ToActionResult(file.Error);
        Response.Headers.CacheControl = "private, no-store";
        return File(file.Value.Content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file.Value.Name);
    }

    private static string? Empty(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}
