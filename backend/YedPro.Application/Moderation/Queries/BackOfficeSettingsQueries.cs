namespace YedPro.Application.Moderation.Queries;

/// <summary>Nombre de personnes qui recevraient un message.</summary>
public sealed record CountAudienceQuery(Guid AdminId, BroadcastAudience Audience) : IQuery<AudienceDto>;

/// <summary>Les 50 derniers messages envoyés.</summary>
public sealed record GetBroadcastsQuery : IQuery<IReadOnlyList<BroadcastDto>>;

public sealed record GetStaffQuery : IQuery<IReadOnlyList<StaffMemberDto>>;

public sealed record GetBannedWordsQuery : IQuery<IReadOnlyList<BannedWordDto>>;

/// <summary>Demandes d'aide : en attente d'abord (la plus ancienne en tête), puis les plus récentes.</summary>
public sealed record GetSupportRequestsQuery(SupportStatus? Status, int Skip, int Take) : IQuery<AdminSupportPageDto>;
