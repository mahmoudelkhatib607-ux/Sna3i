namespace YedPro.Application.Appointments.Commands;

/// <summary>
/// Réponse ou annulation d'un rendez-vous : l'artisan confirme ou refuse une demande,
/// le client ou l'artisan annule (<paramref name="Target"/> : Confirmed, Declined ou Cancelled).
/// </summary>
public sealed record ChangeAppointmentStatusCommand(Guid UserId, Guid AppointmentId, AppointmentStatus Target) : ICommand;

internal sealed class ChangeAppointmentStatusHandler(IAppointmentRepository appointments, TimeProvider clock)
    : ICommandHandler<ChangeAppointmentStatusCommand>
{
    public async Task<Result<Unit>> Handle(ChangeAppointmentStatusCommand cmd, CancellationToken ct)
    {
        var appointment = await appointments.GetAsync(cmd.AppointmentId, ct);
        if (appointment is null) return Error.NotFound();

        var now = clock.GetUtcNow().UtcDateTime;
        return (cmd.Target switch
        {
            AppointmentStatus.Confirmed => appointment.Confirm(cmd.UserId, now),
            AppointmentStatus.Declined => appointment.Decline(cmd.UserId, now),
            AppointmentStatus.Cancelled => appointment.Cancel(cmd.UserId, now),
            _ => throw new ArgumentOutOfRangeException(nameof(cmd), cmd.Target, "Statut cible non pris en charge.")
        }).ToUnit();
    }
}
