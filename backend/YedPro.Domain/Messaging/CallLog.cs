using System.Globalization;

namespace YedPro.Domain.Messaging;

/// <summary>
/// Trace d'un appel audio / vidéo dans la conversation : bulle « Appel vocal · 2:35 » ou « Appel vidéo manqué ».
/// Un appel sans durée (refusé, annulé, sans réponse, injoignable) est un appel manqué.
/// </summary>
public sealed record CallLog
{
    public const string Audio = "audio";
    public const string Video = "video";

    private CallLog(string kind, int? seconds)
    {
        Kind = kind;
        Seconds = seconds;
    }

    /// <summary>"audio" ou "video".</summary>
    public string Kind { get; }

    /// <summary>Durée de la communication ; null pour un appel manqué.</summary>
    public int? Seconds { get; }

    public bool IsMissed => Seconds is null;

    /// <summary>Tout ce qui n'est pas « video » est un appel vocal.</summary>
    public static string NormalizeKind(string? kind) => kind == Video ? Video : Audio;

    public static CallLog Missed(string? kind) => new(NormalizeKind(kind), null);

    /// <summary>Appel décroché à <paramref name="acceptedAtUtc"/> et terminé à <paramref name="endedAtUtc"/> (secondes entières).</summary>
    public static CallLog Answered(string? kind, DateTime acceptedAtUtc, DateTime endedAtUtc) =>
        new(NormalizeKind(kind), (int)Math.Max(0, (endedAtUtc - acceptedAtUtc).TotalSeconds));

    /// <summary>Appel de durée connue (null = manqué).</summary>
    public static CallLog Of(string? kind, int? seconds) => new(NormalizeKind(kind), seconds);

    /// <summary>Texte de la bulle : « Appel vocal manqué », « Appel vidéo · 1:02:05 ».</summary>
    public string Body => Seconds is { } s ? $"{Label} · {FormatDuration(s)}" : $"{Label} manqué";

    /// <summary>Pièce jointe lue par le front : "{kind}|{secondes|missed}".</summary>
    public string AttachmentUrl => $"{Kind}|{Seconds?.ToString(CultureInfo.InvariantCulture) ?? "missed"}";

    private string Label => Kind == Video ? "Appel vidéo" : "Appel vocal";

    /// <summary>m:ss, ou h:mm:ss à partir d'une heure.</summary>
    public static string FormatDuration(int s) =>
        s >= 3600 ? $"{s / 3600}:{s % 3600 / 60:00}:{s % 60:00}" : $"{s / 60}:{s % 60:00}";
}
