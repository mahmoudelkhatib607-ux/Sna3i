using System.Text.RegularExpressions;

namespace Sna3i.Infrastructure.Sms;

/// <summary>
/// Envoi de SMS. Aucun fournisseur n'est branché pour l'instant : en développement, chaque
/// SMS est écrit dans App_Data/sms (un fichier .txt par message) et dans les logs.
/// Pour la production, remplacer <see cref="SendAsync"/> par l'appel au fournisseur choisi.
/// </summary>
public partial class SmsSender
{
    private readonly ILogger<SmsSender> _log;
    private readonly string _outbox;

    public SmsSender(ILogger<SmsSender> log, IWebHostEnvironment env)
    {
        _log = log;
        _outbox = Path.Combine(env.ContentRootPath, "App_Data", "sms");
    }

    public async Task SendAsync(string phone, string text)
    {
        Directory.CreateDirectory(_outbox);
        var file = Path.Combine(_outbox, $"{DateTime.UtcNow:yyyyMMdd-HHmmss-fff}_{phone.TrimStart('+')}.txt");
        await File.WriteAllTextAsync(file, $"À : {phone}\n{text}\n");
        _log.LogInformation("SMS (dev) pour {Phone} : {Text}", phone, text);
    }

    /// <summary>
    /// Numéro tunisien normalisé au format +216XXXXXXXX (8 chiffres, mobiles 2/4/5/9 et fixes 3/7),
    /// ou null s'il est invalide. Accepte « 22 123 456 », « +216 22123456 », « 0021622123456 ».
    /// </summary>
    public static string? NormalizeTunisian(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var digits = NonDigits().Replace(input, "");
        if (digits.StartsWith("00216")) digits = digits[5..];
        else if (digits.StartsWith("216") && digits.Length == 11) digits = digits[3..];
        return digits.Length == 8 && "234579".Contains(digits[0]) ? "+216" + digits : null;
    }

    [GeneratedRegex(@"\D")]
    private static partial Regex NonDigits();
}
