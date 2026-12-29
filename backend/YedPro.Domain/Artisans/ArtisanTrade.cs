namespace YedPro.Domain.Artisans;

/// <summary>Table de jointure artisan ↔ métier (un artisan peut avoir plusieurs métiers).</summary>
public class ArtisanTrade
{
    public Guid ArtisanProfileUserId { get; set; }
    public ArtisanProfile ArtisanProfile { get; set; } = null!;

    public int TradeId { get; set; }
    public Trade Trade { get; set; } = null!;
}
