namespace YedPro.Domain.Appointments;

/// <summary>Le client a demandé un rendez-vous (en attente de l'artisan).</summary>
public sealed record AppointmentRequested(Guid AppointmentId, Guid ArtisanId, Guid ClientId, DateTime StartAt,
    DateTime OccurredAt) : IDomainEvent;

/// <summary>L'artisan a confirmé le rendez-vous.</summary>
public sealed record AppointmentConfirmed(Guid AppointmentId, Guid ArtisanId, Guid ClientId, DateTime StartAt,
    DateTime OccurredAt) : IDomainEvent;

/// <summary>L'artisan a refusé la demande de rendez-vous.</summary>
public sealed record AppointmentDeclined(Guid AppointmentId, Guid ArtisanId, Guid ClientId, DateTime StartAt,
    DateTime OccurredAt) : IDomainEvent;

/// <summary>Le client ou l'artisan (<paramref name="CancelledBy"/>) a annulé le rendez-vous.</summary>
public sealed record AppointmentCancelled(Guid AppointmentId, Guid ArtisanId, Guid ClientId, DateTime StartAt,
    Guid CancelledBy, DateTime OccurredAt) : IDomainEvent
{
    public bool ByArtisan => CancelledBy == ArtisanId;
}

/// <summary>
/// Rappel à envoyer au client et à l'artisan d'un rendez-vous confirmé : la veille (24 h avant, avec e-mail)
/// ou dans la dernière heure (<paramref name="LastHour"/>).
/// </summary>
public sealed record AppointmentReminderDue(Guid AppointmentId, Guid ArtisanId, Guid ClientId, DateTime StartAt,
    string? Address, bool LastHour, DateTime OccurredAt) : IDomainEvent;
