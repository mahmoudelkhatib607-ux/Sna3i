namespace YedPro.Domain.Appointments;

/// <summary>Plage hebdomadaire en heure de Tunis : jour (0 = dimanche … 6 = samedi), minutes depuis minuit.</summary>
public sealed record WeeklyTimeRange(int DayOfWeek, int StartMinute, int EndMinute);

/// <summary>Période déjà prise dans l'agenda d'un artisan (UTC) : demande en attente ou rendez-vous confirmé.</summary>
public readonly record struct BookedPeriod(DateTime StartAt, DateTime EndAt)
{
    public bool Overlaps(DateTime startUtc, DateTime endUtc) => StartAt < endUtc && EndAt > startUtc;
}

/// <summary>Créneaux libres d'un jour de Tunis (débuts en UTC, dans l'ordre des plages).</summary>
public sealed record FreeDay(DateOnly Day, IReadOnlyList<DateTime> Starts);

/// <summary>
/// Horaires hebdomadaires d'un artisan (objet-valeur) : plages d'au moins une heure, sans chevauchement le même jour.
/// Tant que l'artisan n'a rien défini, les horaires par défaut s'appliquent (lun.–sam., 8 h–12 h et 14 h–18 h).
/// Des horaires sans aucune plage veulent dire « pas de rendez-vous en ligne ».
/// </summary>
public sealed class WeeklySchedule
{
    /// <summary>Au plus 4 plages par jour en moyenne.</summary>
    public const int MaxRanges = 7 * 4;

    /// <summary>Horaires par défaut tant que l'artisan n'a rien défini : lun.–sam., 8 h–12 h et 14 h–18 h.</summary>
    public static readonly WeeklySchedule Default = new(
        Enumerable.Range(1, 6).SelectMany(d => new[]
        {
            new WeeklyTimeRange(d, 8 * 60, 12 * 60),
            new WeeklyTimeRange(d, 14 * 60, 18 * 60)
        }).ToList(),
        isDefault: true);

    private WeeklySchedule(IReadOnlyList<WeeklyTimeRange> ranges, bool isDefault)
    {
        Ranges = ranges;
        IsDefault = isDefault;
    }

    public IReadOnlyList<WeeklyTimeRange> Ranges { get; }

    /// <summary>Horaires par défaut (l'artisan n'a rien défini).</summary>
    public bool IsDefault { get; }

    /// <summary>
    /// Horaires saisis par l'artisan (remplacent tout) : au plus <see cref="MaxRanges"/> plages, chacune d'au moins
    /// un créneau dans la journée, sans chevauchement le même jour. Aucune plage = pas de rendez-vous en ligne.
    /// </summary>
    public static Result<WeeklySchedule> Create(IReadOnlyList<WeeklyTimeRange> ranges)
    {
        if (ranges.Count > MaxRanges) return AppointmentErrors.TooManyRanges;
        foreach (var r in ranges)
        {
            if (r.DayOfWeek is < 0 or > 6 || r.StartMinute < 0 || r.EndMinute > 1440
                || r.EndMinute - r.StartMinute < AgendaRules.SlotMinutes)
                return AppointmentErrors.InvalidRange;
        }
        foreach (var day in ranges.GroupBy(r => r.DayOfWeek))
        {
            var ordered = day.OrderBy(r => r.StartMinute).ToList();
            for (var i = 1; i < ordered.Count; i++)
                if (ordered[i].StartMinute < ordered[i - 1].EndMinute)
                    return AppointmentErrors.OverlappingRanges;
        }
        return new WeeklySchedule(ranges.ToList(), isDefault: false);
    }

    /// <summary>
    /// Horaires enregistrés (triés par jour puis par heure) : aucune ligne = horaires par défaut ;
    /// la ligne vide qui signifie « pas de rendez-vous en ligne » est écartée.
    /// </summary>
    public static WeeklySchedule FromStored(IReadOnlyList<WeeklyTimeRange> stored) =>
        stored.Count == 0
            ? Default
            : new WeeklySchedule(stored.Where(r => r.EndMinute > r.StartMinute).ToList(), isDefault: false);

    /// <summary>
    /// Lignes à enregistrer pour l'artisan. Sans aucune plage, une ligne vide est gardée
    /// pour ne pas retomber sur les horaires par défaut.
    /// </summary>
    public IReadOnlyList<AvailabilitySlot> ToSlots(Guid artisanId) =>
        Ranges.Count == 0
            ? [AvailabilitySlot.Create(artisanId, 0, 0, 0)]
            : Ranges.Select(r => AvailabilitySlot.Create(artisanId, r.DayOfWeek, r.StartMinute, r.EndMinute)).ToList();

    /// <summary>
    /// Créneaux libres d'une heure, jour par jour (heure de Tunis) à partir de <paramref name="from"/> :
    /// pas avant le préavis de 2 h, pas au-delà de l'horizon de réservation, et sans chevaucher une période déjà prise.
    /// </summary>
    public IReadOnlyList<FreeDay> FreeSlots(DateOnly from, int days, IReadOnlyCollection<BookedPeriod> booked, DateTime nowUtc)
    {
        var earliest = nowUtc.AddMinutes(AgendaRules.MinNoticeMinutes);
        var lastDay = AgendaRules.TunisDay(nowUtc).AddDays(AgendaRules.MaxDaysAhead);

        var result = new List<FreeDay>();
        for (var i = 0; i < days; i++)
        {
            var day = from.AddDays(i);
            if (day > lastDay) break;
            var starts = new List<DateTime>();
            foreach (var r in Ranges.Where(r => r.DayOfWeek == (int)day.DayOfWeek))
            {
                for (var m = r.StartMinute; m + AgendaRules.SlotMinutes <= r.EndMinute; m += AgendaRules.SlotMinutes)
                {
                    var start = TunisTime.ToUtc(day, m);
                    var end = start.AddMinutes(AgendaRules.SlotMinutes);
                    if (start < earliest) continue;
                    if (booked.Any(b => b.Overlaps(start, end))) continue;
                    starts.Add(start);
                }
            }
            result.Add(new FreeDay(day, starts));
        }
        return result;
    }

    /// <summary>Le créneau commençant à <paramref name="startUtc"/> est-il libre ?</summary>
    public bool IsFree(DateTime startUtc, IReadOnlyCollection<BookedPeriod> booked, DateTime nowUtc)
    {
        var day = AgendaRules.TunisDay(startUtc);
        return FreeSlots(day, 1, booked, nowUtc).Any(d => d.Day == day && d.Starts.Contains(startUtc));
    }
}
