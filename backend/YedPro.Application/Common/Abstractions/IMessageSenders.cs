namespace YedPro.Application.Common.Abstractions;

/// <summary>Envoi d'e-mails.</summary>
public interface IEmailSender
{
    /// <param name="textForLog">Texte utile en développement (lien à ouvrir), écrit dans le journal.</param>
    Task SendAsync(string to, string subject, string htmlBody, string? textForLog = null);
}

/// <summary>Envoi de SMS.</summary>
public interface ISmsSender
{
    Task SendAsync(string phone, string text);
}
