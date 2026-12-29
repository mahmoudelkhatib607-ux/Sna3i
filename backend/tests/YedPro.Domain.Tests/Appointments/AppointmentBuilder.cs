using YedPro.Domain.Appointments;

namespace YedPro.Domain.Tests.Appointments;

/// <summary>Rendez-vous valides pour les tests (heure de Tunis = UTC+1, horaires par défaut de l'artisan).</summary>
internal static class AppointmentBuilder
{
    /// <summary>Lundi 28 décembre 2026, 9 h à Tunis.</summary>
    public static readonly DateTime Now = new(2026, 12, 28, 8, 0, 0, DateTimeKind.Utc);

    /// <summary>Mardi 29 décembre 2026, 10 h à Tunis : créneau libre des horaires par défaut.</summary>
    public static readonly DateTime TomorrowAtTen = new(2026, 12, 29, 9, 0, 0, DateTimeKind.Utc);

    public static Result<Appointment> Request(Guid? artisanId = null, Guid? clientId = null, DateTime? start = null,
        int pending = 0, IReadOnlyCollection<BookedPeriod>? booked = null, string? note = null, string? address = null,
        WeeklySchedule? schedule = null, DateTime? now = null) =>
        Appointment.Request(artisanId ?? Guid.NewGuid(), clientId ?? Guid.NewGuid(), start ?? TomorrowAtTen, note, address,
            pending, schedule ?? WeeklySchedule.Default, booked ?? [], now ?? Now);

    /// <summary>Demande en attente, événement de création déjà consommé.</summary>
    public static Appointment Requested(Guid artisanId, Guid clientId, DateTime? start = null, DateTime? now = null)
    {
        var appointment = Request(artisanId, clientId, start, now: now).Value;
        appointment.ClearDomainEvents();
        return appointment;
    }

    public static Appointment Confirmed(Guid artisanId, Guid clientId, DateTime? start = null)
    {
        var appointment = Requested(artisanId, clientId, start);
        Assert.True(appointment.Confirm(artisanId, Now).IsSuccess);
        appointment.ClearDomainEvents();
        return appointment;
    }
}
