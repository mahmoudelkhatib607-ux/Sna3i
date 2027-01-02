using System.Net;
using System.Net.Mail;

namespace YedPro.Infrastructure.Email;

public class EmailOptions
{
    public string From { get; set; } = "YedPro <no-reply@yedpro.tn>";
    /// <summary>Serveur SMTP. Vide = pas d'envoi : en développement, les e-mails sont écrits en .eml dans <see cref="PickupDirectory"/>.</summary>
    public string? SmtpHost { get; set; }
    public int SmtpPort { get; set; } = 587;
    public string? SmtpUser { get; set; }
    public string? SmtpPassword { get; set; }
    public bool EnableSsl { get; set; } = true;
    /// <summary>Dossier (relatif à la racine de l'API) des e-mails en développement.</summary>
    public string PickupDirectory { get; set; } = "App_Data/mails";
}

/// <summary>
/// Envoi d'e-mails. En développement (pas de SMTP configuré), chaque e-mail est
/// enregistré comme fichier .eml (ouvrable dans Outlook / Thunderbird) et le lien
/// éventuel est écrit dans les logs.
/// </summary>
public class EmailSender : IEmailSender
{
    private readonly EmailOptions _opt;
    private readonly ILogger<EmailSender> _log;
    private readonly string _pickup;
    private readonly bool _development;

    public bool IsAvailable => _development || !string.IsNullOrWhiteSpace(_opt.SmtpHost);

    public EmailSender(EmailOptions opt, ILogger<EmailSender> log, IWebHostEnvironment env)
    {
        _opt = opt;
        _log = log;
        _development = env.IsDevelopment();
        _pickup = Path.Combine(env.ContentRootPath, opt.PickupDirectory);
    }

    public async Task SendAsync(string to, string subject, string htmlBody, string? textForLog = null)
    {
        if (!IsAvailable) return;

        using var msg = new MailMessage { Subject = subject, Body = htmlBody, IsBodyHtml = true };
        msg.From = new MailAddress(ParseAddress(_opt.From).address, ParseAddress(_opt.From).name);
        msg.To.Add(to);

        using var smtp = new SmtpClient();
        if (string.IsNullOrWhiteSpace(_opt.SmtpHost))
        {
            Directory.CreateDirectory(_pickup);
            smtp.DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory;
            smtp.PickupDirectoryLocation = _pickup;
            _log.LogInformation("E-mail (dev) pour {To} : « {Subject} » — enregistré dans {Dir}. {Text}",
                to, subject, _pickup, textForLog);
        }
        else
        {
            smtp.Host = _opt.SmtpHost;
            smtp.Port = _opt.SmtpPort;
            smtp.EnableSsl = _opt.EnableSsl;
            if (!string.IsNullOrEmpty(_opt.SmtpUser))
                smtp.Credentials = new NetworkCredential(_opt.SmtpUser, _opt.SmtpPassword);
        }
        await smtp.SendMailAsync(msg);
    }

    private static (string address, string name) ParseAddress(string from)
    {
        var lt = from.IndexOf('<');
        return lt < 0 ? (from.Trim(), "YedPro") : (from[(lt + 1)..].TrimEnd('>', ' '), from[..lt].Trim());
    }
}
