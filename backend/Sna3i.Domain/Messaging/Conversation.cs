namespace Sna3i.Domain.Messaging;

/// <summary>Conversation 1-à-1 entre un client et un artisan (CDC §4.6). Paire unique.</summary>
public class Conversation
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid ClientId { get; set; }
    public ApplicationUser Client { get; set; } = null!;

    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime LastMessageAt { get; set; } = DateTime.UtcNow;

    public ICollection<Message> Messages { get; set; } = new List<Message>();
    public ICollection<Quote> Quotes { get; set; } = new List<Quote>();

    public bool IsArtisan(Guid userId) => ArtisanId == userId;
    public bool IsClient(Guid userId) => ClientId == userId;
    public bool HasParticipant(Guid userId) => ClientId == userId || ArtisanId == userId;

    /// <summary>Remonte la conversation en tête de liste (nouveau message, nouveau devis…).</summary>
    public void RecordActivity(DateTime atUtc) => LastMessageAt = atUtc;
}
