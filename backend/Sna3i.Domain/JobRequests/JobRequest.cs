namespace Sna3i.Domain.JobRequests;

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

    /// <summary>Un devis de cet artisan a été accepté : la demande encore ouverte lui est attribuée.</summary>
    public void AssignTo(Guid artisanId)
    {
        if (Status != JobRequestStatus.Open) return;
        Status = JobRequestStatus.Assigned;
        AssignedArtisanId = artisanId;
    }

    /// <summary>Clôture la demande (travaux terminés) si elle ne l’est pas déjà.</summary>
    public void Close(DateTime nowUtc)
    {
        if (Status == JobRequestStatus.Closed) return;
        Status = JobRequestStatus.Closed;
        ClosedAt = nowUtc;
    }
}
