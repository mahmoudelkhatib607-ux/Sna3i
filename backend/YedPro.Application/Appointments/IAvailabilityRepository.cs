namespace YedPro.Application.Appointments;

/// <summary>Horaires hebdomadaires des artisans (plages de disponibilité enregistrées).</summary>
public interface IAvailabilityRepository
{
    /// <summary>L'utilisateur a-t-il un profil artisan ?</summary>
    Task<bool> ArtisanExistsAsync(Guid artisanId, CancellationToken ct = default);

    /// <summary>Horaires de l'artisan (ceux par défaut s'il n'a rien défini).</summary>
    Task<WeeklySchedule> GetScheduleAsync(Guid artisanId, CancellationToken ct = default);

    /// <summary>Remplace toutes les plages de l'artisan (enregistré avec la commande).</summary>
    Task ReplaceScheduleAsync(Guid artisanId, WeeklySchedule schedule, CancellationToken ct = default);
}
