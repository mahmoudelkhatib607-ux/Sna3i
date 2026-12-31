using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Users.Commands;
using YedPro.Application.Users.Queries;

namespace YedPro.Api.Controllers;

/// <summary>Présence, recherche de personnes (@mentions), langue et blocages.</summary>
[Authorize]
[ApiController]
[Route("users")]
public class UsersController : ApiControllerBase
{
    private const int MaxPresenceIds = 100;

    public record LanguageDto(string Language);

    /// <summary>
    /// PUT /users/me/language — langue de l'interface (fr, ar, aeb), utilisée pour les notifications
    /// produites par le serveur (y compris les notifications push quand l'appli est fermée).
    /// </summary>
    [HttpPut("me/language")]
    public Task<IActionResult> SetLanguage(LanguageDto dto) =>
        SendNoContent(new SetLanguageCommand(CurrentUserId, dto.Language));

    /// <summary>GET /users/me/roles — mes rôles du moment (l'accès à l'administration peut changer après la connexion).</summary>
    [HttpGet("me/roles")]
    public IReadOnlyList<string> MyRoles() => User.FindAll(ClaimTypes.Role).Select(c => c.Value).Distinct().ToArray();

    /// <summary>GET /users/presence?ids=a,b,c — en ligne / dernière activité (100 ids max).</summary>
    [HttpGet("presence")]
    public Task<ActionResult<IReadOnlyList<PresenceDto>>> Presence([FromQuery] string? ids)
    {
        var list = (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(s => Guid.TryParse(s, out var id) ? id : Guid.Empty)
            .Where(id => id != Guid.Empty).Distinct().Take(MaxPresenceIds).ToList();
        return Send(new GetPresenceQuery(CurrentUserId, list));
    }

    /// <summary>GET /users/search?q=… — personnes à mentionner (8 max, hors blocages).</summary>
    [HttpGet("search")]
    public Task<ActionResult<IReadOnlyList<UserLiteDto>>> Search([FromQuery] string? q) =>
        Send(new SearchUsersQuery(CurrentUserId, q));

    /// <summary>GET /users/blocked — personnes que j'ai bloquées.</summary>
    [HttpGet("blocked")]
    public Task<ActionResult<IReadOnlyList<BlockedUserDto>>> Blocked() =>
        Send(new GetBlockedUsersQuery(CurrentUserId));

    /// <summary>POST /users/{id}/block — bloquer : plus de messages, d'appels, ni de contenu mutuel.</summary>
    [HttpPost("{id:guid}/block")]
    public Task<IActionResult> Block(Guid id) =>
        SendNoContent(new BlockUserCommand(CurrentUserId, id));

    /// <summary>DELETE /users/{id}/block — débloquer.</summary>
    [HttpDelete("{id:guid}/block")]
    public Task<IActionResult> Unblock(Guid id) =>
        SendNoContent(new UnblockUserCommand(CurrentUserId, id));
}
