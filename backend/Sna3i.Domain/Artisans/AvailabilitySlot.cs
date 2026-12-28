namespace Sna3i.Domain.Artisans;

/// <summary>Plage horaire hebdomadaire de disponibilité (heure de Tunis).</summary>
public class AvailabilitySlot
{
    public int Id { get; set; }
    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;
    public int DayOfWeek { get; set; }     // 0 = dimanche … 6 = samedi
    public int StartMinute { get; set; }   // 480 = 08:00
    public int EndMinute { get; set; }     // 1020 = 17:00
}
