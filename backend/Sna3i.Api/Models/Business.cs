using Sna3i.Api.Enums;

namespace Sna3i.Api.Models;

/// <summary>Demande de travaux : le client décrit son besoin, les artisans du métier répondent.</summary>
public class JobRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ClientId { get; set; }
    public ApplicationUser Client { get; set; } = null!;
    public int TradeId { get; set; }
    public Trade Trade { get; set; } = null!;
    public int? CityId { get; set; }
    public City? City { get; set; }

    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal? Budget { get; set; }                 // budget indicatif (DT)
    public bool IsUrgent { get; set; }
    public DateTime? PreferredDate { get; set; }         // date souhaitée (jour, UTC minuit)

    public JobRequestStatus Status { get; set; } = JobRequestStatus.Open;
    public Guid? AssignedArtisanId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ClosedAt { get; set; }

    public ICollection<JobRequestPhoto> Photos { get; set; } = new List<JobRequestPhoto>();
    public ICollection<JobRequestResponse> Responses { get; set; } = new List<JobRequestResponse>();
}

public class JobRequestPhoto
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid JobRequestId { get; set; }
    public JobRequest JobRequest { get; set; } = null!;
    public string Url { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}

/// <summary>Réponse d'un artisan à une demande : ouvre la conversation avec le client.</summary>
public class JobRequestResponse
{
    public Guid JobRequestId { get; set; }
    public JobRequest JobRequest { get; set; } = null!;
    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;
    public Guid ConversationId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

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

/// <summary>Visite d'un profil artisan (une par visiteur et par jour) pour le tableau de bord.</summary>
public class ProfileView
{
    public long Id { get; set; }
    public Guid ArtisanId { get; set; }
    /// <summary>Id de l'utilisateur connecté, ou empreinte anonyme (hachée) pour les visiteurs.</summary>
    public string VisitorKey { get; set; } = string.Empty;
    public DateOnly Day { get; set; }       // jour à l'heure de Tunis
    public DateTime ViewedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Réalisation « avant / après » du portfolio.</summary>
public class PortfolioItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string BeforeUrl { get; set; } = string.Empty;
    public string AfterUrl { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Pièce justificative (CIN, patente). Le fichier est stocké dans App_Data (jamais servi
/// en statique) et n'est lisible que par son propriétaire et les administrateurs.
/// </summary>
public class VerificationDocument
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public DocumentType Type { get; set; }
    public string StoredName { get; set; } = string.Empty;
    public string OriginalName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long Size { get; set; }
    public DocumentStatus Status { get; set; } = DocumentStatus.Pending;
    public string? ReviewNote { get; set; }
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReviewedAt { get; set; }
}
