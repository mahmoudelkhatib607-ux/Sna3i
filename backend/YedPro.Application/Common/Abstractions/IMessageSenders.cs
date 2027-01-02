namespace YedPro.Application.Common.Abstractions;

/// <summary>Envoi d'e-mails.</summary>
public interface IEmailSender
{
    /// <summary>Un service d'envoi est-il branché ? Sinon rien ne part, et rien n'est écrit (un lien secret ne traîne pas sur le serveur).</summary>
    bool IsAvailable { get; }

    /// <param name="textForLog">Texte utile en développement (lien à ouvrir), écrit dans le journal.</param>
    Task SendAsync(string to, string subject, string htmlBody, string? textForLog = null);
}

/// <summary>Envoi de SMS.</summary>
public interface ISmsSender
{
    /// <inheritdoc cref="IEmailSender.IsAvailable"/>
    bool IsAvailable { get; }

    Task SendAsync(string phone, string text);
}
