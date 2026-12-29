using YedPro.Domain.Appointments;

namespace YedPro.Domain.Tests.Appointments;

public class AppointmentTests
{
    private static readonly DateTime Now = AppointmentBuilder.Now;
    private static readonly Guid ArtisanId = Guid.NewGuid();
    private static readonly Guid ClientId = Guid.NewGuid();

    [Fact]
    public void Le_client_demande_un_creneau_libre()
    {
        var appointment = AppointmentBuilder.Request(ArtisanId, ClientId, note: "  Fuite sous l'évier ", address: "   ").Value;

        Assert.Equal(AppointmentStatus.Requested, appointment.Status);
        Assert.Equal(AppointmentBuilder.TomorrowAtTen, appointment.StartAt);
        Assert.Equal(AppointmentBuilder.TomorrowAtTen.AddHours(1), appointment.EndAt);
        Assert.Equal("Fuite sous l'évier", appointment.Note);
        Assert.Null(appointment.Address);
        Assert.Equal(Now, appointment.CreatedAt);
        var requested = Assert.IsType<AppointmentRequested>(Assert.Single(appointment.GetDomainEvents()));
        Assert.Equal((ArtisanId, ClientId), (requested.ArtisanId, requested.ClientId));
    }

    [Fact]
    public void On_ne_prend_pas_rendez_vous_avec_soi_meme() =>
        Assert.Equal(AppointmentErrors.CannotBookYourself, AppointmentBuilder.Request(ArtisanId, ArtisanId).Error);

    [Fact]
    public void Pas_plus_de_trois_demandes_en_attente_chez_un_artisan()
    {
        Assert.True(AppointmentBuilder.Request(pending: 2).IsSuccess);
        Assert.Equal(AppointmentErrors.TooManyPending, AppointmentBuilder.Request(pending: 3).Error);
    }

    [Fact]
    public void Un_creneau_pris_ou_hors_horaires_est_en_conflit()
    {
        var start = AppointmentBuilder.TomorrowAtTen;
        Assert.Equal(AppointmentErrors.SlotUnavailable,
            AppointmentBuilder.Request(booked: [new BookedPeriod(start, start.AddHours(1))]).Error);
        Assert.Equal(AppointmentErrors.SlotUnavailable, AppointmentBuilder.Request(start: start.AddHours(3)).Error); // 13 h
        Assert.Equal(AppointmentErrors.SlotUnavailable, AppointmentBuilder.Request(start: Now.AddHours(1)).Error);  // préavis
    }

    [Fact]
    public void L_artisan_confirme_une_demande()
    {
        var appointment = AppointmentBuilder.Requested(ArtisanId, ClientId);

        Assert.True(appointment.Confirm(ArtisanId, Now).IsSuccess);
        Assert.Equal(AppointmentStatus.Confirmed, appointment.Status);
        Assert.Equal(Now, appointment.RespondedAt);
        Assert.False(appointment.Reminder24hSent); // rendez-vous dans plus de 24 h
        Assert.IsType<AppointmentConfirmed>(Assert.Single(appointment.GetDomainEvents()));
    }

    [Fact]
    public void Une_confirmation_de_derniere_minute_ne_declenche_pas_les_rappels_depasses()
    {
        var appointment = AppointmentBuilder.Requested(ArtisanId, ClientId);
        var halfAnHourBefore = appointment.StartAt.AddMinutes(-30);

        Assert.True(appointment.Confirm(ArtisanId, halfAnHourBefore).IsSuccess);
        Assert.True(appointment.Reminder24hSent);
        Assert.True(appointment.Reminder1hSent);
    }

    [Fact]
    public void Le_client_ne_confirme_ni_ne_refuse()
    {
        var appointment = AppointmentBuilder.Requested(ArtisanId, ClientId);

        Assert.Equal(AppointmentErrors.ActionNotAllowed, appointment.Confirm(ClientId, Now).Error);
        Assert.Equal(AppointmentErrors.ActionNotAllowed, appointment.Decline(ClientId, Now).Error);
        Assert.Equal(AppointmentStatus.Requested, appointment.Status);
        Assert.Empty(appointment.GetDomainEvents());
    }

    [Fact]
    public void Un_tiers_ne_peut_rien_faire_avant_meme_les_autres_regles()
    {
        var appointment = AppointmentBuilder.Requested(ArtisanId, ClientId);
        var past = appointment.EndAt.AddMinutes(1);

        Assert.Equal(AppointmentErrors.NotParticipant, appointment.Confirm(Guid.NewGuid(), past).Error);
        Assert.Equal(AppointmentErrors.NotParticipant, appointment.Cancel(Guid.NewGuid(), Now).Error);
    }

    [Fact]
    public void Un_rendez_vous_passe_ne_change_plus()
    {
        var appointment = AppointmentBuilder.Requested(ArtisanId, ClientId);
        var past = appointment.EndAt.AddMinutes(1);

        Assert.Equal(AppointmentErrors.InPast, appointment.Confirm(ArtisanId, past).Error);
        Assert.Equal(AppointmentErrors.InPast, appointment.Cancel(ClientId, past).Error);
        Assert.True(appointment.Cancel(ClientId, appointment.EndAt).IsSuccess); // jusqu'à la fin du créneau
    }

    [Fact]
    public void L_artisan_refuse_une_demande_une_seule_fois()
    {
        var appointment = AppointmentBuilder.Requested(ArtisanId, ClientId);

        Assert.True(appointment.Decline(ArtisanId, Now).IsSuccess);
        Assert.Equal(AppointmentStatus.Declined, appointment.Status);
        Assert.IsType<AppointmentDeclined>(Assert.Single(appointment.GetDomainEvents()));
        Assert.Equal(AppointmentErrors.ActionNotAllowed, appointment.Decline(ArtisanId, Now).Error);
        Assert.Equal(AppointmentErrors.ActionNotAllowed, appointment.Cancel(ClientId, Now).Error);
    }

    [Fact]
    public void Le_client_ou_l_artisan_annule_un_rendez_vous_en_attente_ou_confirme()
    {
        var requested = AppointmentBuilder.Requested(ArtisanId, ClientId);
        Assert.True(requested.Cancel(ClientId, Now).IsSuccess);
        var byClient = Assert.IsType<AppointmentCancelled>(Assert.Single(requested.GetDomainEvents()));
        Assert.False(byClient.ByArtisan);
        Assert.Equal(AppointmentErrors.ActionNotAllowed, requested.Cancel(ClientId, Now).Error);

        var confirmed = AppointmentBuilder.Confirmed(ArtisanId, ClientId);
        Assert.True(confirmed.Cancel(ArtisanId, Now).IsSuccess);
        Assert.Equal(AppointmentStatus.Cancelled, confirmed.Status);
        Assert.True(Assert.IsType<AppointmentCancelled>(Assert.Single(confirmed.GetDomainEvents())).ByArtisan);
    }

    [Fact]
    public void Le_rappel_de_la_veille_puis_celui_de_la_derniere_heure_partent_une_fois()
    {
        var appointment = AppointmentBuilder.Confirmed(ArtisanId, ClientId);
        var dayBefore = appointment.StartAt.AddHours(-20);
        var lastHour = appointment.StartAt.AddMinutes(-40);

        Assert.False(appointment.RecordDueReminder(appointment.StartAt.AddHours(-30))); // trop tôt
        Assert.True(appointment.RecordDueReminder(dayBefore));
        Assert.True(appointment.Reminder24hSent);
        Assert.False(appointment.Reminder1hSent);
        Assert.False(Assert.IsType<AppointmentReminderDue>(Assert.Single(appointment.GetDomainEvents())).LastHour);
        appointment.ClearDomainEvents();

        Assert.False(appointment.RecordDueReminder(dayBefore.AddMinutes(1))); // déjà envoyé
        Assert.True(appointment.RecordDueReminder(lastHour));
        Assert.True(appointment.Reminder1hSent);
        Assert.True(Assert.IsType<AppointmentReminderDue>(Assert.Single(appointment.GetDomainEvents())).LastHour);
        Assert.False(appointment.IsReminderDue(lastHour.AddMinutes(1)));
    }

    [Fact]
    public void Pas_de_rappel_pour_un_rendez_vous_non_confirme_ou_commence()
    {
        var requested = AppointmentBuilder.Requested(ArtisanId, ClientId);
        Assert.False(requested.IsReminderDue(requested.StartAt.AddHours(-2)));

        var confirmed = AppointmentBuilder.Confirmed(ArtisanId, ClientId);
        Assert.False(confirmed.IsReminderDue(confirmed.StartAt));
    }
}
