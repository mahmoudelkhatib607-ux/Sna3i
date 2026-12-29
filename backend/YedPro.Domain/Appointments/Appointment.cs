namespace YedPro.Domain.Appointments;

/// <summary>
/// Rendez-vous (visite, diagnostic, intervention) entre un client et un artisan : racine de l'agrégat.
/// Cycle : demandé par le client → confirmé ou refusé par l'artisan ; annulable par l'un ou l'autre tant qu'il
/// est en attente ou confirmé. Les rappels (veille et dernière heure) sont notés pour n'être envoyés qu'une fois.
/// </summary>
public sealed class Appointment : AggregateRoot<Guid>
{
    private Appointment() { } // EF Core

    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;
    public Guid ClientId { get; private set; }
    public ApplicationUser Client { get; private set; } = null!;

    public DateTime StartAt { get; private set; }   // UTC
    public DateTime EndAt { get; private set; }     // UTC
    public AppointmentStatus Status { get; private set; } = AppointmentStatus.Requested;
    public string? Note { get; private set; }
    public string? Address { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime? RespondedAt { get; private set; }

    public bool Reminder24hSent { get; private set; }
    public bool Reminder1hSent { get; private set; }

    public bool IsArtisan(Guid userId) => ArtisanId == userId;
    public bool HasParticipant(Guid userId) => ArtisanId == userId || ClientId == userId;
    public bool IsPast(DateTime nowUtc) => EndAt < nowUtc;

    /// <summary>
    /// Le client demande un créneau d'une heure à l'artisan : pas avec soi-même, au plus
    /// <see cref="AgendaRules.MaxPendingRequestsPerArtisan"/> demandes en attente chez lui,
    /// et le créneau doit être libre dans ses horaires (<paramref name="booked"/> : périodes déjà prises ce jour-là).
    /// </summary>
    public static Result<Appointment> Request(Guid artisanId, Guid clientId, DateTime startUtc, string? note, string? address,
        int pendingWithArtisan, WeeklySchedule schedule, IReadOnlyCollection<BookedPeriod> booked, DateTime nowUtc)
    {
        if (artisanId == clientId) return AppointmentErrors.CannotBookYourself;
        if (pendingWithArtisan >= AgendaRules.MaxPendingRequestsPerArtisan) return AppointmentErrors.TooManyPending;
        if (!schedule.IsFree(startUtc, booked, nowUtc)) return AppointmentErrors.SlotUnavailable;

        var appointment = new Appointment
        {
            Id = Guid.NewGuid(),
            ArtisanId = artisanId,
            ClientId = clientId,
            StartAt = startUtc,
            EndAt = startUtc.AddMinutes(AgendaRules.SlotMinutes),
            Status = AppointmentStatus.Requested,
            Note = Clean(note),
            Address = Clean(address),
            CreatedAt = nowUtc
        };
        appointment.Raise(new AppointmentRequested(appointment.Id, artisanId, clientId, startUtc, nowUtc));
        return appointment;
    }

    /// <summary>
    /// L'artisan confirme une demande en attente. Après une confirmation de dernière minute,
    /// les rappels déjà dépassés (veille, dernière heure) sont considérés comme envoyés.
    /// </summary>
    public Result Confirm(Guid userId, DateTime nowUtc)
    {
        var check = CheckCanAct(userId, nowUtc);
        if (check.IsFailure) return check;
        if (!IsArtisan(userId) || Status != AppointmentStatus.Requested) return AppointmentErrors.ActionNotAllowed;

        Status = AppointmentStatus.Confirmed;
        RespondedAt = nowUtc;
        var left = StartAt - nowUtc;
        if (left <= TimeSpan.FromHours(24)) Reminder24hSent = true;
        if (left <= TimeSpan.FromHours(1)) Reminder1hSent = true;
        Raise(new AppointmentConfirmed(Id, ArtisanId, ClientId, StartAt, nowUtc));
        return Result.Success();
    }

    /// <summary>L'artisan refuse une demande en attente.</summary>
    public Result Decline(Guid userId, DateTime nowUtc)
    {
        var check = CheckCanAct(userId, nowUtc);
        if (check.IsFailure) return check;
        if (!IsArtisan(userId) || Status != AppointmentStatus.Requested) return AppointmentErrors.ActionNotAllowed;

        Status = AppointmentStatus.Declined;
        RespondedAt = nowUtc;
        Raise(new AppointmentDeclined(Id, ArtisanId, ClientId, StartAt, nowUtc));
        return Result.Success();
    }

    /// <summary>Le client ou l'artisan annule un rendez-vous en attente ou confirmé.</summary>
    public Result Cancel(Guid userId, DateTime nowUtc)
    {
        var check = CheckCanAct(userId, nowUtc);
        if (check.IsFailure) return check;
        if (Status is not (AppointmentStatus.Requested or AppointmentStatus.Confirmed)) return AppointmentErrors.ActionNotAllowed;

        Status = AppointmentStatus.Cancelled;
        RespondedAt = nowUtc;
        Raise(new AppointmentCancelled(Id, ArtisanId, ClientId, StartAt, userId, nowUtc));
        return Result.Success();
    }

    /// <summary>
    /// Un rappel est dû pour un rendez-vous confirmé à venir : celui de la veille (dans les 24 h) ou celui
    /// de la dernière heure, s'il n'a pas encore été envoyé.
    /// </summary>
    public bool IsReminderDue(DateTime nowUtc) =>
        Status == AppointmentStatus.Confirmed && StartAt > nowUtc
        && ((!Reminder24hSent && StartAt <= nowUtc.AddHours(24)) || (!Reminder1hSent && StartAt <= nowUtc.AddHours(1)));

    /// <summary>
    /// Note le rappel dû comme envoyé (dans la dernière heure, les deux rappels le sont) et lève
    /// <see cref="AppointmentReminderDue"/>. Renvoie faux s'il n'y avait aucun rappel à envoyer.
    /// </summary>
    public bool RecordDueReminder(DateTime nowUtc)
    {
        if (!IsReminderDue(nowUtc)) return false;
        var lastHour = StartAt <= nowUtc.AddHours(1);
        Reminder24hSent = true;
        if (lastHour) Reminder1hSent = true;
        Raise(new AppointmentReminderDue(Id, ArtisanId, ClientId, StartAt, Address, lastHour, nowUtc));
        return true;
    }

    /// <summary>Seuls les participants agissent, et seulement sur un rendez-vous qui n'est pas passé.</summary>
    private Result CheckCanAct(Guid userId, DateTime nowUtc)
    {
        if (!HasParticipant(userId)) return AppointmentErrors.NotParticipant;
        if (IsPast(nowUtc)) return AppointmentErrors.InPast;
        return Result.Success();
    }

    private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}
