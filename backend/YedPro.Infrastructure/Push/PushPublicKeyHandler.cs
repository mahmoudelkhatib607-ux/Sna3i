using YedPro.Application.Notifications.Queries;

namespace YedPro.Infrastructure.Push;

/// <summary>Clé publique VAPID du serveur (le navigateur s'en sert pour s'abonner).</summary>
internal sealed class GetPushPublicKeyHandler(WebPushSender sender) : IQueryHandler<GetPushPublicKeyQuery, PushPublicKeyDto>
{
    public Task<Result<PushPublicKeyDto>> Handle(GetPushPublicKeyQuery query, CancellationToken ct) =>
        Task.FromResult<Result<PushPublicKeyDto>>(new PushPublicKeyDto(sender.PublicKey));
}
