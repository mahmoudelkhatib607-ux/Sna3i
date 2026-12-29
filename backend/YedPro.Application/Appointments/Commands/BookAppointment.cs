namespace YedPro.Application.Appointments.Commands;

/// <summary>Le client réserve un créneau libre chez un artisan (en attente de confirmation) ; renvoie l'identifiant du rendez-vous.</summary>
public sealed record BookAppointmentCommand(Guid ClientId, Guid ArtisanId, DateTime StartAt, string? Note, string? Address)
    : ICommand<Guid>;

/// <summary>Contrôle d'entrée : on ne prend pas rendez-vous avec soi-même.</summary>
internal sealed class BookAppointmentValidator : IValidator<BookAppointmentCommand>
{
    public IEnumerable<Error> Validate(BookAppointmentCommand cmd)
    {
        if (cmd.ClientId == cmd.ArtisanId) yield return AppointmentErrors.CannotBookYourself;
    }
}

internal sealed class BookAppointmentHandler(
    IAppointmentRepository appointments,
    IAvailabilityRepository availability,
    IBlockingRules blocking,
    TimeProvider clock) : ICommandHandler<BookAppointmentCommand, Guid>
{
    public async Task<Result<Guid>> Handle(BookAppointmentCommand cmd, CancellationToken ct)
    {
        if (!await availability.ArtisanExistsAsync(cmd.ArtisanId, ct)) return AppointmentErrors.ArtisanNotFound;
        if (await blocking.IsBlockedEitherWayAsync(cmd.ClientId, cmd.ArtisanId, ct)) return AppointmentErrors.Blocked;
        var pending = await appointments.CountPendingAsync(cmd.ClientId, cmd.ArtisanId, ct);
        // Règle du domaine (Appointment.Request), vérifiée ici aussi pour ne pas charger l'agenda pour rien.
        if (pending >= AgendaRules.MaxPendingRequestsPerArtisan) return AppointmentErrors.TooManyPending;

        // Le créneau demandé doit être libre ce jour-là (heure de Tunis) dans les horaires de l'artisan.
        var start = DateTime.SpecifyKind(cmd.StartAt.ToUniversalTime(), DateTimeKind.Utc);
        var (fromUtc, toUtc) = AgendaRules.WindowUtc(AgendaRules.TunisDay(start), 1);
        var schedule = await availability.GetScheduleAsync(cmd.ArtisanId, ct);
        var booked = await appointments.GetBookedPeriodsAsync(cmd.ArtisanId, fromUtc, toUtc, ct);

        var created = Appointment.Request(cmd.ArtisanId, cmd.ClientId, start, cmd.Note, cmd.Address,
            pending, schedule, booked, clock.GetUtcNow().UtcDateTime);
        if (created.IsFailure) return created.Error;

        appointments.Add(created.Value);
        return created.Value.Id;
    }
}
