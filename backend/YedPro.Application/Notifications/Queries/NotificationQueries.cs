namespace YedPro.Application.Notifications.Queries;

/// <summary>Mes notifications, les plus récentes d'abord (50 au plus).</summary>
public sealed record GetMyNotificationsQuery(Guid UserId) : IQuery<IReadOnlyList<NotificationDto>>;

/// <summary>Nombre de mes notifications non lues (pastille de la cloche).</summary>
public sealed record GetUnreadNotificationCountQuery(Guid UserId) : IQuery<int>;

/// <summary>Clé publique VAPID à donner au navigateur pour s'abonner aux notifications push.</summary>
public sealed record GetPushPublicKeyQuery : IQuery<PushPublicKeyDto>;

public sealed record PushPublicKeyDto(string PublicKey);
