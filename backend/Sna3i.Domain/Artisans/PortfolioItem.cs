namespace Sna3i.Domain.Artisans;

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
