namespace YedPro.Application.Users.Queries;

/// <summary>En ligne ou dernière activité ; les personnes bloquées (dans un sens ou l'autre) paraissent hors ligne.</summary>
public sealed record GetPresenceQuery(Guid UserId, IReadOnlyList<Guid> UserIds) : IQuery<IReadOnlyList<PresenceDto>>;

/// <summary>Personnes à mentionner : mes contacts d'abord, 8 au plus, hors blocages et comptes verrouillés.</summary>
public sealed record SearchUsersQuery(Guid UserId, string? Term) : IQuery<IReadOnlyList<UserLiteDto>>;

/// <summary>Personnes que j'ai bloquées, les plus récentes d'abord.</summary>
public sealed record GetBlockedUsersQuery(Guid UserId) : IQuery<IReadOnlyList<BlockedUserDto>>;
