namespace YedPro.Application.Appointments;

/// <summary>E-mails de rappel envoyés la veille d'un rendez-vous (en français), au client puis à l'artisan.</summary>
public interface IAppointmentReminderMailer
{
    /// <summary>Un e-mail à chacun des deux participants qui a une adresse ; un envoi en échec est journalisé.</summary>
    Task SendDayBeforeAsync(Guid clientId, Guid artisanId, DateTime startAt, string? address, CancellationToken ct = default);
}
