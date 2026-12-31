namespace YedPro.Domain.Artisans;

/// <summary>Règles métier des profils d'artisans non respectées (messages traduits côté Angular).</summary>
public static class ArtisanErrors
{
    public static readonly Error InvalidPortfolioPhotos = Error.Validation("Photos invalides.");
    /// <summary>Plus de <see cref="PortfolioItem.MaxPerSide"/> photos ou vidéos d'un même côté.</summary>
    public static readonly Error TooManyPortfolioMedia = Error.Validation("Maximum 10 photos ou vidéos avant, et 10 après.");
    /// <summary>Portfolio plein (<see cref="PortfolioItem.MaxPerArtisan"/> réalisations).</summary>
    public static readonly Error PortfolioFull = Error.Validation("Maximum 60 réalisations.");

    /// <summary>Un artisan ne modifie que son propre profil.</summary>
    public static readonly Error NotProfileOwner = Error.Forbidden();

    /// <summary>Profil, compte ou réalisation introuvable (réponse standard).</summary>
    public static readonly Error NotFound = Error.NotFound();

    public static readonly Error UnknownFeatureDuration = Error.Validation("Durée inconnue.");
}
