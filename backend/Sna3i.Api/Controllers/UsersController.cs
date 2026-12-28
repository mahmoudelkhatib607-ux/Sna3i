using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>Présence, recherche de personnes (@mentions) et blocages.</summary>
[Authorize]
[ApiController]
[Route("users")]
public class UsersController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly PresenceTracker _presence;

    public UsersController(AppDbContext db, PresenceTracker presence)
    {
        _db = db;
        _presence = presence;
    }

    public record LanguageDto(string Language);

    /// <summary>
    /// PUT /users/me/language — langue de l'interface (fr, ar, aeb), utilisée pour les notifications
    /// produites par le serveur (y compris les notifications push quand l'appli est fermée).
    /// </summary>
    [HttpPut("me/language")]
    public async Task<IActionResult> SetLanguage(LanguageDto dto)
    {
        if (!Langs.All.Contains(dto.Language)) return BadRequest("Langue non prise en charge.");
        var me = User.GetUserId();
        await _db.Users.Where(u => u.Id == me).ExecuteUpdateAsync(s => s.SetProperty(u => u.Language, dto.Language));
        return NoContent();
    }

    /// <summary>GET /users/presence?ids=a,b,c — en ligne / dernière activité (100 ids max).</summary>
    [HttpGet("presence")]
    public async Task<IEnumerable<PresenceDto>> Presence([FromQuery] string? ids)
    {
        var list = (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(s => Guid.TryParse(s, out var g) ? g : Guid.Empty)
            .Where(g => g != Guid.Empty).Distinct().Take(100).ToList();
        if (list.Count == 0) return Array.Empty<PresenceDto>();

        // Pas de présence pour les personnes bloquées (dans un sens ou dans l'autre).
        var me = User.GetUserId();
        var blocked = await SocialRules.BlockedWith(_db, me).Where(id => list.Contains(id)).ToListAsync();
        var online = _presence.OnlineAmong(list);
        var lastSeen = await _db.Users.Where(u => list.Contains(u.Id))
            .Select(u => new { u.Id, u.LastSeenAt }).ToDictionaryAsync(u => u.Id, u => u.LastSeenAt);

        return list.Where(id => lastSeen.ContainsKey(id)).Select(id => blocked.Contains(id)
            ? new PresenceDto(id, false, null)
            : new PresenceDto(id, online.Contains(id), lastSeen[id]));
    }

    /// <summary>GET /users/search?q=… — personnes à mentionner (8 max, hors blocages).</summary>
    [HttpGet("search")]
    public async Task<IEnumerable<UserLiteDto>> Search([FromQuery] string? q)
    {
        var term = (q ?? "").Trim();
        if (term.Length < 1) return Array.Empty<UserLiteDto>();
        var me = User.GetUserId();
        var blocked = SocialRules.BlockedWith(_db, me);

        // Les personnes avec qui j'ai déjà un lien (conversation, abonnement) d'abord.
        var contacts = _db.Conversations.Where(c => c.ClientId == me).Select(c => c.ArtisanId)
            .Union(_db.Conversations.Where(c => c.ArtisanId == me).Select(c => c.ClientId))
            .Union(_db.Follows.Where(f => f.FollowerId == me).Select(f => f.ArtisanId));

        return await _db.Users
            .Where(u => u.Id != me && !blocked.Contains(u.Id) && u.FullName.Contains(term)
                        && (u.LockoutEnd == null || u.LockoutEnd < DateTimeOffset.UtcNow))
            .OrderByDescending(u => contacts.Contains(u.Id))
            .ThenByDescending(u => u.FullName.StartsWith(term))
            .ThenBy(u => u.FullName)
            .Take(8)
            .Select(u => new UserLiteDto(u.Id, u.FullName, u.AvatarUrl, u.ArtisanProfile != null))
            .ToListAsync();
    }

    /// <summary>GET /users/blocked — personnes que j'ai bloquées.</summary>
    [HttpGet("blocked")]
    public async Task<IEnumerable<BlockedUserDto>> Blocked()
    {
        var me = User.GetUserId();
        return await _db.UserBlocks.Where(b => b.BlockerId == me)
            .OrderByDescending(b => b.CreatedAt)
            .Select(b => new BlockedUserDto(b.BlockedId, b.Blocked.FullName, b.Blocked.AvatarUrl, b.CreatedAt))
            .ToListAsync();
    }

    /// <summary>POST /users/{id}/block — bloquer : plus de messages, d'appels, ni de contenu mutuel.</summary>
    [HttpPost("{id:guid}/block")]
    public async Task<IActionResult> Block(Guid id)
    {
        var me = User.GetUserId();
        if (id == me) return BadRequest("Vous ne pouvez pas vous bloquer vous-même.");
        if (!await _db.Users.AnyAsync(u => u.Id == id)) return NotFound();
        if (await _db.UserBlocks.FindAsync(me, id) is null)
        {
            _db.UserBlocks.Add(new UserBlock { BlockerId = me, BlockedId = id });
            // Comme sur Facebook : le blocage supprime les abonnements dans les deux sens.
            await _db.Follows.Where(f => (f.FollowerId == me && f.ArtisanId == id) || (f.FollowerId == id && f.ArtisanId == me))
                .ExecuteDeleteAsync();
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    /// <summary>DELETE /users/{id}/block — débloquer.</summary>
    [HttpDelete("{id:guid}/block")]
    public async Task<IActionResult> Unblock(Guid id)
    {
        var me = User.GetUserId();
        await _db.UserBlocks.Where(b => b.BlockerId == me && b.BlockedId == id).ExecuteDeleteAsync();
        return NoContent();
    }
}
