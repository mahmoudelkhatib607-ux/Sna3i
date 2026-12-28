namespace Sna3i.Domain.JobRequests;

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
