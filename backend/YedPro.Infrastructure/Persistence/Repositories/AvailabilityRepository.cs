using Microsoft.EntityFrameworkCore;
using YedPro.Application.Appointments;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class AvailabilityRepository(AppDbContext db) : IAvailabilityRepository
{
    public Task<bool> ArtisanExistsAsync(Guid artisanId, CancellationToken ct = default) =>
        db.ArtisanProfiles.AnyAsync(p => p.UserId == artisanId, ct);

    public async Task<WeeklySchedule> GetScheduleAsync(Guid artisanId, CancellationToken ct = default)
    {
        var stored = await db.AvailabilitySlots.Where(a => a.ArtisanId == artisanId)
            .OrderBy(a => a.DayOfWeek).ThenBy(a => a.StartMinute)
            .Select(a => new WeeklyTimeRange(a.DayOfWeek, a.StartMinute, a.EndMinute)).ToListAsync(ct);
        return WeeklySchedule.FromStored(stored);
    }

    /// <summary>Anciennes plages supprimées et nouvelles ajoutées dans le même enregistrement.</summary>
    public async Task ReplaceScheduleAsync(Guid artisanId, WeeklySchedule schedule, CancellationToken ct = default)
    {
        var current = await db.AvailabilitySlots.Where(a => a.ArtisanId == artisanId).ToListAsync(ct);
        db.AvailabilitySlots.RemoveRange(current);
        db.AvailabilitySlots.AddRange(schedule.ToSlots(artisanId));
    }
}
