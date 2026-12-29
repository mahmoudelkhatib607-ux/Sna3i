namespace YedPro.Domain.Catalog;

/// <summary>Délégation (zone de couverture), ou ville entière pour Tunis et Sousse.</summary>
public class City
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;   // "Tunis"
    public string Governorate { get; set; } = string.Empty; // "Tunis"
    /// <summary>Centre-ville (recherche « près de moi » : distances calculées à l'échelle de la ville).</summary>
    public double Latitude { get; set; }
    public double Longitude { get; set; }
}
