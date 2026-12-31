namespace YedPro.Domain.Catalog;

/// <summary>Métier manuel (peintre, ferronnier, plombier…). Les premiers sont livrés avec l'application, l'administrateur en ajoute.</summary>
public class Trade
{
    public const int NameMaxLength = 60;

    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;   // "Peintre"
    public string Slug { get; set; } = string.Empty;   // "peintre"
    /// <summary>Nom arabe donné par l'administrateur ; vide pour un métier livré avec l'application (déjà traduit).</summary>
    public string? NameAr { get; private set; }
    /// <summary>Masqué : plus proposé dans les listes, mais gardé par ceux qui l'ont déjà.</summary>
    public bool IsArchived { get; private set; }

    public ICollection<ArtisanTrade> ArtisanTrades { get; set; } = new List<ArtisanTrade>();
    public ICollection<Post> Posts { get; set; } = new List<Post>();

    /// <param name="slug">Nom écrit pour une adresse web, déjà calculé.</param>
    public Result Describe(string? name, string? nameAr, string slug, bool archived)
    {
        var names = CatalogErrors.Check(name, nameAr);
        if (names.IsFailure) return names.Error;
        if (slug.Length == 0) return CatalogErrors.NameRequired; // nom entièrement en arabe : l'adresse serait vide
        (Name, NameAr) = names.Value;
        Slug = slug;
        IsArchived = archived;
        return Result.Success();
    }
}
