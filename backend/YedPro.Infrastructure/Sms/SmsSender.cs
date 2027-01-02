namespace YedPro.Infrastructure.Sms;

/// <summary>
/// Envoi de SMS. Aucun fournisseur n'est branché pour l'instant : en développement, chaque
/// SMS est écrit dans App_Data/sms (un fichier .txt par message) et dans les logs.
/// En production, rien n'est envoyé ni écrit : un code secret ne doit pas rester dans un fichier du serveur.
/// Pour l'activer, remplacer <see cref="SendAsync"/> et <see cref="IsAvailable"/> par l'appel au fournisseur choisi.
/// </summary>
public class SmsSender : ISmsSender
{
    private readonly ILogger<SmsSender> _log;
    private readonly string _outbox;

    public bool IsAvailable { get; }

    public SmsSender(ILogger<SmsSender> log, IWebHostEnvironment env)
    {
        _log = log;
        IsAvailable = env.IsDevelopment();
        _outbox = Path.Combine(env.ContentRootPath, "App_Data", "sms");
    }

    public async Task SendAsync(string phone, string text)
    {
        if (!IsAvailable) return;
        Directory.CreateDirectory(_outbox);
        var file = Path.Combine(_outbox, $"{DateTime.UtcNow:yyyyMMdd-HHmmss-fff}_{phone.TrimStart('+')}.txt");
        await File.WriteAllTextAsync(file, $"À : {phone}\n{text}\n");
        _log.LogInformation("SMS (dev) pour {Phone} : {Text}", phone, text);
    }
}
