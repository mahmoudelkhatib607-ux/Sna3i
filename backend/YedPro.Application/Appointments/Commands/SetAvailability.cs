namespace YedPro.Application.Appointments.Commands;

/// <summary>L'artisan définit ses horaires hebdomadaires (remplacent tout ; aucune plage = pas de rendez-vous en ligne).</summary>
public sealed record SetAvailabilityCommand(Guid ArtisanId, IReadOnlyList<AvailabilitySlotDto> Slots) : ICommand;

internal sealed class SetAvailabilityHandler(IAvailabilityRepository availability) : ICommandHandler<SetAvailabilityCommand>
{
    public async Task<Result<Unit>> Handle(SetAvailabilityCommand cmd, CancellationToken ct)
    {
        var schedule = WeeklySchedule.Create(
            cmd.Slots.Select(s => new WeeklyTimeRange(s.DayOfWeek, s.StartMinute, s.EndMinute)).ToList());
        if (schedule.IsFailure) return schedule.Error;

        await availability.ReplaceScheduleAsync(cmd.ArtisanId, schedule.Value, ct);
        return Unit.Value;
    }
}
