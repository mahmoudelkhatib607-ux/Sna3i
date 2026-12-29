using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Social.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Hashtags des publications (leurs publications se lisent avec GET /posts?hashtag=).</summary>
[ApiController]
[Route("hashtags")]
public class HashtagsController : ApiControllerBase
{
    /// <summary>Utilisateur connecté, ou null pour un visiteur anonyme (endpoints publics).</summary>
    private Guid? ViewerId => User.Identity?.IsAuthenticated == true ? CurrentUserId : null;

    /// <summary>GET /hashtags — les plus utilisés en ce moment, ou ceux qui commencent par q.</summary>
    [HttpGet]
    public Task<ActionResult<IReadOnlyList<HashtagDto>>> List([FromQuery] string? q = null) =>
        Send(new GetHashtagsQuery(ViewerId, q));

    /// <summary>GET /hashtags/{tag} — nom affiché et nombre de publications.</summary>
    [HttpGet("{tag}")]
    public Task<ActionResult<HashtagDto>> Get(string tag) => Send(new GetHashtagQuery(ViewerId, tag));
}
