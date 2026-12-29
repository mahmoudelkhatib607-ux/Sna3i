namespace YedPro.Domain.Appointments;

/// <summary>
/// Règles de l'agenda : créneaux d'une heure, préavis de 2 h, réservation jusqu'à 60 jours à l'avance,
/// au plus 3 demandes en attente par client chez un même artisan. Les jours sont ceux de Tunis (<see cref="TunisTime"/>).
/// </summary>
public static class AgendaRules
{
    /// <summary>Durée d'un créneau (et d'un rendez-vous).</summary>
    public const int SlotMinutes = 60;

    /// <summary>Pas de réservation à moins de 2 h.</summary>
    public const int MinNoticeMinutes = 120;

    /// <summary>Horizon de réservation (jours, à partir d'aujourd'hui).</summary>
    public const int MaxDaysAhead = 60;

    /// <summary>Demandes en attente qu'un client peut avoir en même temps chez un artisan.</summary>
    public const int MaxPendingRequestsPerArtisan = 3;

    /// <summary>Jour de Tunis d'un instant UTC.</summary>
    public static DateOnly TunisDay(DateTime utc) => DateOnly.FromDateTime(TunisTime.ToLocal(utc));

    /// <summary>Nombre de jours de créneaux demandé, ramené entre 1 et <see cref="MaxDaysAhead"/>.</summary>
    public static int ClampDays(int days) => Math.Clamp(days, 1, MaxDaysAhead);

    /// <summary>Fenêtre UTC couvrant <paramref name="days"/> jours de Tunis à partir de <paramref name="from"/> (minuit à minuit).</summary>
    public static (DateTime FromUtc, DateTime ToUtc) WindowUtc(DateOnly from, int days) =>
        (TunisTime.ToUtc(from, 0), TunisTime.ToUtc(from.AddDays(days), 0));
}
