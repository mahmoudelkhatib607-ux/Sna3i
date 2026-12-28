namespace Sna3i.Domain.Reviews;

/// <summary>Avis + note (1–5 étoiles) laissé par un client sur un artisan (CDC §4.8).</summary>
public class Review
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid ArtisanId { get; set; }                 // artisan noté
    public ArtisanProfile Artisan { get; set; } = null!;

    public Guid ClientId { get; set; }                  // auteur de l'avis
    public ApplicationUser Client { get; set; } = null!;

    public int Rating { get; set; }                     // 1..5
    public string? Comment { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public bool IsReported { get; set; }                // signalé comme abusif
    public bool IsHidden { get; set; }                  // masqué par l'admin
    /// <summary>Avis vérifié : laissé après un devis accepté avec cet artisan.</summary>
    public bool IsVerified { get; set; }
    public Guid? QuoteId { get; set; }
}
