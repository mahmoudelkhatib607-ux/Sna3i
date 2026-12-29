namespace YedPro.Domain.Artisans;

/// <summary>
/// Période du tableau de bord de l'artisan : les <see cref="Days"/> derniers jours (heure de Tunis),
/// aujourd'hui compris, et la période précédente de même durée (pour les évolutions).
/// </summary>
public sealed record DashboardPeriod
{
    /// <summary>Durées proposées ; toute autre valeur donne la durée par défaut.</summary>
    public static readonly IReadOnlyList<int> AllowedDays = [7, 30, 90];
    public const int DefaultDays = 30;

    private DashboardPeriod(int days, DateOnly from)
    {
        Days = days;
        From = from;
    }

    public int Days { get; }

    /// <summary>Premier jour de la période (heure de Tunis).</summary>
    public DateOnly From { get; }

    /// <summary>Premier jour de la période précédente.</summary>
    public DateOnly PreviousFrom => From.AddDays(-Days);

    /// <summary>Début de la période (minuit à Tunis), en UTC.</summary>
    public DateTime FromUtc => TunisTime.ToUtc(From, 0);

    /// <summary>Début de la période précédente (minuit à Tunis), en UTC.</summary>
    public DateTime PreviousFromUtc => TunisTime.ToUtc(PreviousFrom, 0);

    /// <summary>Chaque jour de la période, du plus ancien à aujourd'hui.</summary>
    public IEnumerable<DateOnly> EachDay() => Enumerable.Range(0, Days).Select(i => From.AddDays(i));

    /// <summary>Période se terminant aujourd'hui (heure de Tunis) ; 7, 30 ou 90 jours, sinon 30.</summary>
    public static DashboardPeriod EndingAt(DateTime nowUtc, int requestedDays)
    {
        var days = AllowedDays.Contains(requestedDays) ? requestedDays : DefaultDays;
        var today = DateOnly.FromDateTime(TunisTime.ToLocal(nowUtc));
        return new DashboardPeriod(days, today.AddDays(-(days - 1)));
    }
}
