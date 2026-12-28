using System.Globalization;

namespace Sna3i.Api.Services;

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

    /// <summary>« mar. 29 déc. à 10:00 ».</summary>
    public static string Format(DateTime utc)
    {
        var l = ToLocal(utc);
        return l.ToString("ddd d MMM", Fr) + " à " + l.ToString("HH:mm", Fr);
    }

    /// <summary>« demain à 10:00 », « aujourd'hui à 15:30 » ou la date complète.</summary>
    public static string Relative(DateTime utc)
    {
        var l = ToLocal(utc);
        var d = DateOnly.FromDateTime(l);
        if (d == Today) return "aujourd'hui à " + l.ToString("HH:mm", Fr);
        if (d == Today.AddDays(1)) return "demain à " + l.ToString("HH:mm", Fr);
        return Format(utc);
    }
}
