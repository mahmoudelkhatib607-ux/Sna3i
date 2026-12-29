using Microsoft.EntityFrameworkCore;
using YedPro.Application.Users.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Users;

internal sealed class GetPresenceHandler(AppDbContext db, IOnlineUsers onlineUsers)
    : IQueryHandler<GetPresenceQuery, IReadOnlyList<PresenceDto>>
{
    public async Task<Result<IReadOnlyList<PresenceDto>>> Handle(GetPresenceQuery query, CancellationToken ct)
    {
        var ids = query.UserIds;
        if (ids.Count == 0) return Result.Success<IReadOnlyList<PresenceDto>>([]);

        // Pas de présence pour les personnes bloquées (dans un sens ou dans l'autre).
        var blocked = await SocialRules.BlockedWith(db, query.UserId).Where(id => ids.Contains(id)).ToListAsync(ct);
        var online = onlineUsers.OnlineAmong(ids);
        var lastSeen = await db.Users.Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, u.LastSeenAt }).ToDictionaryAsync(u => u.Id, u => u.LastSeenAt, ct);

        return Result.Success<IReadOnlyList<PresenceDto>>(ids.Where(lastSeen.ContainsKey)
            .Select(id => blocked.Contains(id)
                ? new PresenceDto(id, false, null)
                : new PresenceDto(id, online.Contains(id), lastSeen[id]))
            .ToList());
    }
}

internal sealed class SearchUsersHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<SearchUsersQuery, IReadOnlyList<UserLiteDto>>
{
    public async Task<Result<IReadOnlyList<UserLiteDto>>> Handle(SearchUsersQuery query, CancellationToken ct)
    {
        var term = (query.Term ?? "").Trim();
        if (term.Length < 1) return Result.Success<IReadOnlyList<UserLiteDto>>([]);
        var me = query.UserId;
        var now = clock.GetUtcNow();
        var blocked = SocialRules.BlockedWith(db, me);

        // Les personnes avec qui j'ai déjà un lien (conversation, abonnement) d'abord.
        var contacts = db.Conversations.Where(c => c.ClientId == me).Select(c => c.ArtisanId)
            .Union(db.Conversations.Where(c => c.ArtisanId == me).Select(c => c.ClientId))
            .Union(db.Follows.Where(f => f.FollowerId == me).Select(f => f.ArtisanId));

        return Result.Success<IReadOnlyList<UserLiteDto>>(await db.Users
            .Where(u => u.Id != me && !blocked.Contains(u.Id) && u.FullName.Contains(term)
                        && (u.LockoutEnd == null || u.LockoutEnd < now))
            .OrderByDescending(u => contacts.Contains(u.Id))
            .ThenByDescending(u => u.FullName.StartsWith(term))
            .ThenBy(u => u.FullName)
            .Take(8)
            .Select(u => new UserLiteDto(u.Id, u.FullName, u.AvatarUrl, u.ArtisanProfile != null))
            .ToListAsync(ct));
    }
}

internal sealed class GetBlockedUsersHandler(AppDbContext db) : IQueryHandler<GetBlockedUsersQuery, IReadOnlyList<BlockedUserDto>>
{
    public async Task<Result<IReadOnlyList<BlockedUserDto>>> Handle(GetBlockedUsersQuery query, CancellationToken ct) =>
        Result.Success<IReadOnlyList<BlockedUserDto>>(await db.UserBlocks.Where(b => b.BlockerId == query.UserId)
            .OrderByDescending(b => b.CreatedAt)
            .Select(b => new BlockedUserDto(b.BlockedId, b.Blocked.FullName, b.Blocked.AvatarUrl, b.CreatedAt))
            .ToListAsync(ct));
}
