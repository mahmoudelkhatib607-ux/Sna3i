namespace Sna3i.Api.Models;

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
}
