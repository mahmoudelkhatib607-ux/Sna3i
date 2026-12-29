using Microsoft.EntityFrameworkCore;
using YedPro.Application.Appointments;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class AppointmentRepository(AppDbContext db) : IAppointmentRepository
{
    public Task<Appointment?> GetAsync(Guid id, CancellationToken ct = default) =>
        db.Appointments.FirstOrDefaultAsync(a => a.Id == id, ct);

    public void Add(Appointment appointment) => db.Appointments.Add(appointment);

    public Task<int> CountPendingAsync(Guid clientId, Guid artisanId, CancellationToken ct = default) =>
        db.Appointments.CountAsync(a => a.ClientId == clientId && a.ArtisanId == artisanId
                                        && a.Status == AppointmentStatus.Requested, ct);

    public async Task<IReadOnlyList<BookedPeriod>> GetBookedPeriodsAsync(Guid artisanId, DateTime fromUtc, DateTime toUtc,
        CancellationToken ct = default)
    {
        var taken = await db.Appointments
            .Where(a => a.ArtisanId == artisanId && a.StartAt < toUtc && a.EndAt > fromUtc
                        && (a.Status == AppointmentStatus.Requested || a.Status == AppointmentStatus.Confirmed))
            .Select(a => new { a.StartAt, a.EndAt }).ToListAsync(ct);
        return taken.Select(t => new BookedPeriod(t.StartAt, t.EndAt)).ToList();
    }

    public async Task<IReadOnlyList<Appointment>> GetDueForReminderAsync(DateTime nowUtc, CancellationToken ct = default) =>
        await db.Appointments
            .Where(a => a.Status == AppointmentStatus.Confirmed && a.StartAt > nowUtc
                        && ((!a.Reminder24hSent && a.StartAt <= nowUtc.AddHours(24)) || (!a.Reminder1hSent && a.StartAt <= nowUtc.AddHours(1))))
            .Take(200).ToListAsync(ct);
}
