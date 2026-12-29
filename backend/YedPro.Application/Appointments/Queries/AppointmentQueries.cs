namespace YedPro.Application.Appointments.Queries;

/// <summary>Horaires hebdomadaires d'un artisan (ceux par défaut s'il n'a rien défini).</summary>
public sealed record GetAvailabilityQuery(Guid ArtisanId) : IQuery<AvailabilityDto>;

/// <summary>Créneaux libres d'un artisan jour par jour (heure de Tunis), à partir d'aujourd'hui, sur 1 à 60 jours.</summary>
public sealed record GetFreeSlotsQuery(Guid ArtisanId, int Days) : IQuery<IReadOnlyList<FreeDayDto>>;

/// <summary>Mes rendez-vous, comme client et comme artisan : à venir (« upcoming ») ou passés (« past »).</summary>
public sealed record GetMyAppointmentsQuery(Guid UserId, string Scope) : IQuery<IReadOnlyList<AppointmentDto>>;

/// <summary>Un rendez-vous, vu par l'un de ses participants.</summary>
public sealed record GetAppointmentQuery(Guid UserId, Guid AppointmentId) : IQuery<AppointmentDto>;
