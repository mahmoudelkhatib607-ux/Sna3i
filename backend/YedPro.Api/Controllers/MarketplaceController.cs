using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using YedPro.Application.Marketplace.Commands;
using YedPro.Application.Marketplace.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Marketplace : outils, matériaux, portes, meubles… vendus entre utilisateurs. Consultation sans compte ;
/// un compte suffit pour vendre, enregistrer une annonce ou écrire au vendeur.
/// </summary>
[Authorize]
[ApiController]
[Route("marketplace")]
public class MarketplaceController : ApiControllerBase
{
    private Guid? ViewerId => User.Identity?.IsAuthenticated == true ? CurrentUserId : null;

    /// <summary>GET /marketplace — annonces à vendre, par texte, rayon, lieu, prix, état ou vendeur.</summary>
    [AllowAnonymous]
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<ListingCardDto>>> Search([FromQuery] string? q, [FromQuery] ListingCategory? category,
        [FromQuery] string? governorate, [FromQuery] int? cityId, [FromQuery] decimal? minPrice, [FromQuery] decimal? maxPrice,
        [FromQuery] ListingCondition? condition, [FromQuery] Guid? sellerId, [FromQuery] ListingSort sort = ListingSort.Recent,
        [FromQuery] int page = 1, [FromQuery] int size = 24) =>
        Send(new SearchListingsQuery(ViewerId, q, category, governorate, cityId, minPrice, maxPrice, condition, sellerId, sort, page, size));

    /// <summary>GET /marketplace/{id} — une annonce (lien permanent).</summary>
    [AllowAnonymous]
    [HttpGet("{id:guid}")]
    public Task<ActionResult<ListingDto>> Get(Guid id) => Send(new GetListingQuery(ViewerId, id, User.IsInRole(Roles.Admin)));

    /// <summary>GET /marketplace/mine — mes annonces, vendues comprises.</summary>
    [HttpGet("mine")]
    public Task<ActionResult<IReadOnlyList<ListingCardDto>>> Mine() => Send(new GetMyListingsQuery(CurrentUserId));

    /// <summary>GET /marketplace/saved — annonces enregistrées.</summary>
    [HttpGet("saved")]
    public Task<ActionResult<IReadOnlyList<ListingCardDto>>> Saved() => Send(new GetSavedListingsQuery(CurrentUserId));

    /// <summary>POST /marketplace — mettre un article en vente ; renvoie l'annonce.</summary>
    [HttpPost]
    [EnableRateLimiting(RateLimits.Content)]
    public async Task<ActionResult<ListingDto>> Publish(SaveListingDto dto)
    {
        var published = await Dispatcher.Send(new PublishListingCommand(CurrentUserId, ContentOf(dto)));
        if (published.IsFailure) return ToActionResult(published.Error);
        return await Send(new GetListingQuery(CurrentUserId, published.Value));
    }

    /// <summary>PUT /marketplace/{id} — le vendeur modifie son annonce.</summary>
    [HttpPut("{id:guid}")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> Edit(Guid id, SaveListingDto dto) =>
        SendNoContent(new EditListingCommand(CurrentUserId, id, ContentOf(dto)));

    /// <summary>PUT /marketplace/{id}/status — disponible, réservé ou vendu.</summary>
    [HttpPut("{id:guid}/status")]
    public Task<IActionResult> ChangeStatus(Guid id, ChangeListingStatusDto dto) =>
        SendNoContent(new ChangeListingStatusCommand(CurrentUserId, id, dto.Status));

    /// <summary>DELETE /marketplace/{id} — le vendeur supprime son annonce.</summary>
    [HttpDelete("{id:guid}")]
    public Task<IActionResult> Delete(Guid id) => SendNoContent(new DeleteListingCommand(CurrentUserId, id));

    /// <summary>POST /marketplace/{id}/contact — écrire au vendeur : la discussion reçoit la carte de l'annonce puis le message.</summary>
    [HttpPost("{id:guid}/contact")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<ActionResult<ListingInquiryResult>> Contact(Guid id, ContactSellerDto dto) =>
        Send(new ContactSellerCommand(CurrentUserId, id, dto.Message));

    /// <summary>POST /marketplace/{id}/save — enregistrer l'annonce.</summary>
    [HttpPost("{id:guid}/save")]
    public Task<IActionResult> Save(Guid id) => SendNoContent(new SaveListingCommand(CurrentUserId, id));

    /// <summary>DELETE /marketplace/{id}/save — retirer l'annonce des enregistrements.</summary>
    [HttpDelete("{id:guid}/save")]
    public Task<IActionResult> Unsave(Guid id) => SendNoContent(new UnsaveListingCommand(CurrentUserId, id));

    private static ListingContent ContentOf(SaveListingDto dto) =>
        new(dto.Title, dto.Price, dto.Category, dto.Condition, dto.CityId, dto.Description, dto.Photos);
}
