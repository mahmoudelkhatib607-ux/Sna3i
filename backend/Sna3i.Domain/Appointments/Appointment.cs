namespace Sna3i.Domain.Appointments;

/// <summary>Rendez-vous (visite, diagnostic, intervention) entre un client et un artisan.</summary>
public class Appointment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;
    public Guid ClientId { get; set; }
    public ApplicationUser Client { get; set; } = null!;

    public DateTime StartAt { get; set; }   // UTC
    public DateTime EndAt { get; set; }     // UTC
    public AppointmentStatus Status { get; set; } = AppointmentStatus.Requested;
    public string? Note { get; set; }
    public string? Address { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RespondedAt { get; set; }

    public bool Reminder24hSent { get; set; }
    public bool Reminder1hSent { get; set; }
}
