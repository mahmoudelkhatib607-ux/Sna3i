namespace YedPro.Application.Appointments;

/// <summary>Dépôt de l'agrégat Rendez-vous (écriture) et lectures qui servent ses règles.</summary>
public interface IAppointmentRepository
{
    Task<Appointment?> GetAsync(Guid id, CancellationToken ct = default);
    void Add(Appointment appointment);

    /// <summary>Demandes du client encore en attente chez cet artisan.</summary>
    Task<int> CountPendingAsync(Guid clientId, Guid artisanId, CancellationToken ct = default);

    /// <summary>Périodes prises (demandes en attente et rendez-vous confirmés) qui chevauchent la fenêtre UTC.</summary>
    Task<IReadOnlyList<BookedPeriod>> GetBookedPeriodsAsync(Guid artisanId, DateTime fromUtc, DateTime toUtc,
        CancellationToken ct = default);

    /// <summary>Rendez-vous confirmés dont un rappel est dû (au plus 200 par passage).</summary>
    Task<IReadOnlyList<Appointment>> GetDueForReminderAsync(DateTime nowUtc, CancellationToken ct = default);
}
