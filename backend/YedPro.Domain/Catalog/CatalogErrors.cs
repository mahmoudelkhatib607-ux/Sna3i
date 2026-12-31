namespace YedPro.Domain.Catalog;

/// <summary>Règles des listes gérées par l'administrateur : métiers et catégories d'annonces.</summary>
public static class CatalogErrors
{
    public static readonly Error NameRequired = Error.Validation("Écrivez un nom d'au moins 3 lettres.");
    public static readonly Error NameTooLong = Error.Validation("Ce texte est trop long.");
    public static readonly Error NameTaken = Error.Conflict("Ce nom existe déjà.");
    public static readonly Error StillUsed = Error.Conflict("Déjà utilisé : masquez-le au lieu de le supprimer.");
    public static readonly Error LastOne = Error.Validation("Gardez au moins un choix visible.");

    /// <summary>Nom français obligatoire et nom arabe facultatif, nettoyés.</summary>
    internal static Result<(string Name, string? NameAr)> Check(string? name, string? nameAr)
    {
        name = name?.Trim() ?? "";
        nameAr = string.IsNullOrWhiteSpace(nameAr) ? null : nameAr.Trim();
        if (name.Count(char.IsLetter) < 3) return NameRequired;
        if (name.Length > Trade.NameMaxLength || nameAr?.Length > Trade.NameMaxLength) return NameTooLong;
        return (name, nameAr);
    }
}
