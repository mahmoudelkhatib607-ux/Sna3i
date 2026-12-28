namespace Sna3i.Domain.Artisans;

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
