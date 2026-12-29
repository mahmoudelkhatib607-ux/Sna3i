namespace YedPro.Domain.Artisans;

/// <summary>
/// Plage horaire hebdomadaire de disponibilité (heure de Tunis), telle qu'enregistrée pour l'agenda.
/// Les plages d'un artisan sont remplacées en bloc à partir de ses horaires
/// (<see cref="WeeklySchedule.ToSlots"/>) ; une plage vide (0 → 0) veut dire « pas de rendez-vous en ligne ».
/// </summary>
public sealed class AvailabilitySlot
{
    private AvailabilitySlot() { } // EF Core

    public int Id { get; private set; }
    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;
    public int DayOfWeek { get; private set; }     // 0 = dimanche … 6 = samedi
    public int StartMinute { get; private set; }   // 480 = 08:00
    public int EndMinute { get; private set; }     // 1020 = 17:00

    internal static AvailabilitySlot Create(Guid artisanId, int dayOfWeek, int startMinute, int endMinute) => new()
    {
        ArtisanId = artisanId,
        DayOfWeek = dayOfWeek,
        StartMinute = startMinute,
        EndMinute = endMinute
    };
}
