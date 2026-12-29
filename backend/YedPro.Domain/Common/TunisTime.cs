using System.Globalization;

namespace YedPro.Domain.Common;

/// <summary>Heure de Tunis (UTC+1, sans heure d'été) : agenda, rappels, statistiques par jour.</summary>
public static class TunisTime
{
    public static readonly CultureInfo Fr = CultureInfo.GetCultureInfo("fr-FR");

    private static readonly TimeZoneInfo Zone = Find();

    private static TimeZoneInfo Find()
    {
        foreach (var id in new[] { "Africa/Tunis", "W. Central Africa Standard Time" })
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); } catch { /* essai suivant */ }
        }
        return TimeZoneInfo.CreateCustomTimeZone("Tunis", TimeSpan.FromHours(1), "Tunis", "Tunis");
    }

    public static DateTime Now => ToLocal(DateTime.UtcNow);
    public static DateOnly Today => DateOnly.FromDateTime(Now);

    public static DateTime ToLocal(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Zone);

    public static DateTime ToUtc(DateOnly day, int minuteOfDay) =>
        TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(day.ToDateTime(TimeOnly.MinValue).AddMinutes(minuteOfDay), DateTimeKind.Unspecified), Zone);

    /// <summary>Arabe de Tunisie : mois « جانفي، فيفري… », chiffres latins.</summary>
    public static readonly CultureInfo ArTn = CultureInfo.GetCultureInfo("ar-TN");

    /// <summary>« mar. 29 déc. à 10:00 » (ar : « الثلاثاء 29 ديسمبر، الساعة 10:00 »).</summary>
    public static string Format(DateTime utc, string lang = Langs.Fr)
    {
        var l = ToLocal(utc);
        var hour = l.ToString("HH:mm", Fr);
        return Langs.Normalize(lang) switch
        {
            Langs.Ar => l.ToString("dddd d MMMM", ArTn) + "، الساعة " + hour,
            Langs.Aeb => l.ToString("dddd d MMMM", ArTn) + " مع " + hour,
            _ => l.ToString("ddd d MMM", Fr) + " à " + hour
        };
    }

    /// <summary>« demain à 10:00 », « aujourd'hui à 15:30 » ou la date complète.</summary>
    public static string Relative(DateTime utc, string lang = Langs.Fr)
    {
        var l = ToLocal(utc);
        var d = DateOnly.FromDateTime(l);
        var hour = l.ToString("HH:mm", Fr);
        lang = Langs.Normalize(lang);
        if (d == Today) return lang switch { Langs.Ar => "اليوم، الساعة " + hour, Langs.Aeb => "اليوم مع " + hour, _ => "aujourd'hui à " + hour };
        if (d == Today.AddDays(1)) return lang switch { Langs.Ar => "غدًا، الساعة " + hour, Langs.Aeb => "غدوة مع " + hour, _ => "demain à " + hour };
        return Format(utc, lang);
    }
}
