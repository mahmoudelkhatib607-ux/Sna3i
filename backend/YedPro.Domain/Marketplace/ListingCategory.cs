namespace YedPro.Domain.Marketplace;

/// <summary>
/// Rayon de la marketplace. Douze sont livrés avec l'application (<see cref="StandardCategories"/>), l'administrateur en ajoute.
/// </summary>
public sealed class ListingCategory
{
    public const int IconMaxLength = 20;
    /// <summary>Dessins proposés (noms des icônes du front).</summary>
    public static readonly string[] Icons =
        ["box", "toolbox", "layers", "grid", "brush", "drop", "bulb", "tree", "window", "fire", "couch", "truck", "tag", "wrench"];

    private ListingCategory() { } // EF Core

    public int Id { get; private set; }
    public string Name { get; private set; } = string.Empty;
    /// <summary>Nom arabe donné par l'administrateur ; vide pour un rayon livré avec l'application (déjà traduit).</summary>
    public string? NameAr { get; private set; }
    public string Icon { get; private set; } = "box";
    /// <summary>Masqué : plus proposé, mais les annonces déjà publiées y restent.</summary>
    public bool IsArchived { get; private set; }

    /// <param name="id">Numéro libre, choisi par l'appelant.</param>
    public static Result<ListingCategory> Create(int id, string? name, string? nameAr, string? icon)
    {
        var category = new ListingCategory { Id = id };
        var described = category.Describe(name, nameAr, icon, archived: false);
        return described.IsFailure ? described.Error : category;
    }

    public Result Describe(string? name, string? nameAr, string? icon, bool archived)
    {
        var names = CatalogErrors.Check(name, nameAr);
        if (names.IsFailure) return names.Error;
        (Name, NameAr) = names.Value;
        Icon = Icons.Contains(icon) ? icon! : "box";
        IsArchived = archived;
        return Result.Success();
    }
}
