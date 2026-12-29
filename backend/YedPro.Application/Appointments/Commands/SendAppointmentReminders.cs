namespace YedPro.Application.Appointments.Commands;

/// <summary>
/// Passage des rappels (tâche de fond, chaque minute) : chaque rendez-vous confirmé dont un rappel est dû
/// est noté comme rappelé ; les notifications et e-mails partent après l'enregistrement. Renvoie le nombre de rappels.
/// </summary>
public sealed record SendAppointmentRemindersCommand : ICommand<int>;

internal sealed class SendAppointmentRemindersHandler(IAppointmentRepository appointments, TimeProvider clock)
    : ICommandHandler<SendAppointmentRemindersCommand, int>
{
    public async Task<Result<int>> Handle(SendAppointmentRemindersCommand cmd, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var due = await appointments.GetDueForReminderAsync(now, ct);
        return due.Count(a => a.RecordDueReminder(now));
    }
}
