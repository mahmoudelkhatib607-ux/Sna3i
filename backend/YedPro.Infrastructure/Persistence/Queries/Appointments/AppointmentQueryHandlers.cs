using Microsoft.EntityFrameworkCore;
using YedPro.Application.Appointments;
using YedPro.Application.Appointments.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Appointments;

internal sealed class GetAvailabilityHandler(IAvailabilityRepository availability)
    : IQueryHandler<GetAvailabilityQuery, AvailabilityDto>
{
    public async Task<Result<AvailabilityDto>> Handle(GetAvailabilityQuery query, CancellationToken ct)
    {
        if (!await availability.ArtisanExistsAsync(query.ArtisanId, ct)) return Error.NotFound();
        var schedule = await availability.GetScheduleAsync(query.ArtisanId, ct);
        return new AvailabilityDto(
            schedule.Ranges.Select(r => new AvailabilitySlotDto(r.DayOfWeek, r.StartMinute, r.EndMinute)).ToList(),
            schedule.IsDefault);
    }
}

internal sealed class GetFreeSlotsHandler(IAvailabilityRepository availability, IAppointmentRepository appointments,
    TimeProvider clock) : IQueryHandler<GetFreeSlotsQuery, IReadOnlyList<FreeDayDto>>
{
    public async Task<Result<IReadOnlyList<FreeDayDto>>> Handle(GetFreeSlotsQuery query, CancellationToken ct)
    {
        if (!await availability.ArtisanExistsAsync(query.ArtisanId, ct)) return Error.NotFound();

        var now = clock.GetUtcNow().UtcDateTime;
        var days = AgendaRules.ClampDays(query.Days);
        var from = AgendaRules.TunisDay(now);
        var schedule = await availability.GetScheduleAsync(query.ArtisanId, ct);
        var (fromUtc, toUtc) = AgendaRules.WindowUtc(from, days);
        var booked = await appointments.GetBookedPeriodsAsync(query.ArtisanId, fromUtc, toUtc, ct);

        return Result.Success<IReadOnlyList<FreeDayDto>>(schedule.FreeSlots(from, days, booked, now)
            .Select(d => new FreeDayDto(d.Day.ToString("yyyy-MM-dd"),
                d.Starts.Select(t => new FreeSlotDto(t, TunisTime.ToLocal(t).ToString("HH:mm")))))
            .ToList());
    }
}

internal sealed class GetMyAppointmentsHandler(AppDbContext db, TimeProvider clock)
    : IQueryHandler<GetMyAppointmentsQuery, IReadOnlyList<AppointmentDto>>
{
    public async Task<Result<IReadOnlyList<AppointmentDto>>> Handle(GetMyAppointmentsQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var now = clock.GetUtcNow().UtcDateTime;
        var q = db.Appointments.AsNoTracking().Where(a => a.ClientId == me || a.ArtisanId == me);
        q = query.Scope == "past"
            ? q.Where(a => a.EndAt < now).OrderByDescending(a => a.StartAt)
            : q.Where(a => a.EndAt >= now).OrderBy(a => a.StartAt);
        return Result.Success<IReadOnlyList<AppointmentDto>>(await q.Take(100).ToDto(me).ToListAsync(ct));
    }
}

internal sealed class GetAppointmentHandler(AppDbContext db) : IQueryHandler<GetAppointmentQuery, AppointmentDto>
{
    public async Task<Result<AppointmentDto>> Handle(GetAppointmentQuery query, CancellationToken ct)
    {
        var appointment = await db.Appointments.AsNoTracking().Where(a => a.Id == query.AppointmentId)
            .ToDto(query.UserId).SingleOrDefaultAsync(ct);
        if (appointment is null) return Error.NotFound();
        if (appointment.ArtisanId != query.UserId && appointment.ClientId != query.UserId) return Error.Forbidden();
        return appointment;
    }
}

internal static class AppointmentProjection
{
    /// <summary>Rendez-vous → DTO, vu par <paramref name="me"/> (client ou artisan).</summary>
    public static IQueryable<AppointmentDto> ToDto(this IQueryable<Appointment> q, Guid me) =>
        q.Select(a => new AppointmentDto(a.Id, a.ArtisanId, a.Artisan.FullName, a.Artisan.AvatarUrl,
                a.ClientId, a.Client.FullName, a.Client.AvatarUrl, a.StartAt, a.EndAt, a.Status, a.Note, a.Address, a.CreatedAt)
            { AsArtisan = a.ArtisanId == me });
}
