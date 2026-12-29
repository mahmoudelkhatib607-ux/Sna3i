namespace YedPro.Domain.JobRequests;

/// <summary>Réponse d'un artisan à une demande : ouvre la conversation avec le client. Une seule par artisan.</summary>
public sealed class JobRequestResponse
{
    private JobRequestResponse() { } // EF Core

    public Guid JobRequestId { get; private set; }
    public JobRequest JobRequest { get; private set; } = null!;
    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;
    public Guid ConversationId { get; private set; }
    public DateTime CreatedAt { get; private set; }

    internal static JobRequestResponse Create(Guid jobRequestId, Guid artisanId, Guid conversationId, DateTime nowUtc) => new()
    {
        JobRequestId = jobRequestId,
        ArtisanId = artisanId,
        ConversationId = conversationId,
        CreatedAt = nowUtc
    };
}
