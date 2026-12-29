namespace YedPro.Application.Notifications;

/// <summary>Réglages des notifications push (configuration de l'application).</summary>
public interface IWebPushSettings
{
    /// <summary>Hôtes de services push autorisés en plus des services connus des navigateurs (WebPush:ExtraHosts).</summary>
    IReadOnlyList<string> ExtraHosts { get; }
}
