using YedPro.Application.Notifications;

namespace YedPro.Infrastructure.Push;

/// <summary>Réglages push lus dans la configuration à chaque demande (modifiables sans redémarrage).</summary>
internal sealed class WebPushSettings(IConfiguration config) : IWebPushSettings
{
    public IReadOnlyList<string> ExtraHosts => config.GetSection("WebPush:ExtraHosts").Get<string[]>() ?? [];
}
