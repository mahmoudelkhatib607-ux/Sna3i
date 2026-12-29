namespace YedPro.Domain.Catalog;

/// <summary>Métier manuel (peintre, ferronnier, plombier…). Référentiel seedé.</summary>
public class Trade
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;   // "Peintre"
    public string Slug { get; set; } = string.Empty;   // "peintre"

    public ICollection<ArtisanTrade> ArtisanTrades { get; set; } = new List<ArtisanTrade>();
    public ICollection<Post> Posts { get; set; } = new List<Post>();
}
