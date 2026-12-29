namespace YedPro.Application.Appointments.EventHandlers;

/// <summary>Nouvelle demande de rendez-vous : l'artisan est notifié.</summary>
internal sealed class NotifyAppointmentRequested(INotificationService notifications, IUserDirectory users)
    : IPostCommitHandler<AppointmentRequested>
{
    public async Task Handle(AppointmentRequested e, CancellationToken ct)
    {
        var clientName = await users.GetFullNameAsync(e.ClientId, ct);
        await notifications.PushAsync(e.ArtisanId, NotificationType.Appointment, "Demande de rendez-vous",
            Loc.T("{0} — {1}", clientName, Loc.Date(e.StartAt)), AppointmentLinks.Agenda);
    }
}

/// <summary>Réponse de l'artisan ou annulation : l'autre participant est notifié.</summary>
internal sealed class NotifyAppointmentChanged(INotificationService notifications, IUserDirectory users)
    : IPostCommitHandler<AppointmentConfirmed>, IPostCommitHandler<AppointmentDeclined>, IPostCommitHandler<AppointmentCancelled>
{
    public async Task Handle(AppointmentConfirmed e, CancellationToken ct)
    {
        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        await notifications.PushAsync(e.ClientId, NotificationType.Appointment, "Rendez-vous confirmé ✅",
            Loc.T("{0} — {1}", artisanName, Loc.Date(e.StartAt)), AppointmentLinks.Agenda);
    }

    public async Task Handle(AppointmentDeclined e, CancellationToken ct)
    {
        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        await notifications.PushAsync(e.ClientId, NotificationType.Appointment, "Rendez-vous refusé",
            Loc.T("{0} n'est pas disponible {1}. Choisissez un autre créneau.", artisanName, Loc.Date(e.StartAt)),
            AppointmentLinks.Agenda);
    }

    public async Task Handle(AppointmentCancelled e, CancellationToken ct)
    {
        var cancelledBy = await users.GetFullNameAsync(e.CancelledBy, ct);
        await notifications.PushAsync(e.ByArtisan ? e.ClientId : e.ArtisanId, NotificationType.Appointment, "Rendez-vous annulé",
            Loc.T("{0} a annulé le rendez-vous du {1}.", cancelledBy, Loc.Date(e.StartAt)), AppointmentLinks.Agenda);
    }
}

/// <summary>
/// Rappel d'un rendez-vous confirmé : notification au client puis à l'artisan (avec l'adresse) ;
/// la veille, un e-mail en plus à chacun.
/// </summary>
internal sealed class SendAppointmentReminder(INotificationService notifications, IUserDirectory users,
    IAppointmentReminderMailer mailer) : IPostCommitHandler<AppointmentReminderDue>
{
    public async Task Handle(AppointmentReminderDue e, CancellationToken ct)
    {
        var artisanName = await users.GetFullNameAsync(e.ArtisanId, ct);
        var clientName = await users.GetFullNameAsync(e.ClientId, ct);
        var when = Loc.RelativeDate(e.StartAt);
        LocText title = e.LastHour ? "Rendez-vous dans moins d'une heure" : "Rappel de rendez-vous";

        await notifications.PushAsync(e.ClientId, NotificationType.Appointment, title,
            Loc.T("Avec {0}, {1}.", artisanName, when), AppointmentLinks.Agenda);
        await notifications.PushAsync(e.ArtisanId, NotificationType.Appointment, title,
            string.IsNullOrWhiteSpace(e.Address)
                ? Loc.T("Avec {0}, {1}.", clientName, when)
                : Loc.T("Avec {0}, {1} — {2}.", clientName, when, e.Address), AppointmentLinks.Agenda);

        if (!e.LastHour)
            await mailer.SendDayBeforeAsync(e.ClientId, e.ArtisanId, e.StartAt, e.Address, ct);
    }
}

internal static class AppointmentLinks
{
    public const string Agenda = "/agenda";
}
