namespace YedPro.Domain.JobRequests;

/// <summary>Règles des demandes de travaux non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class JobRequestErrors
{
    // Publication
    public static readonly Error UnknownTrade = Error.Validation("Métier inconnu.");
    public static readonly Error UnknownCity = Error.Validation("Ville inconnue.");
    public static readonly Error InvalidPhoto = Error.Validation("Photo invalide.");

    /// <summary>Trop de demandes publiées en 24 h.</summary>
    public static readonly Error DailyLimitReached =
        Error.TooManyRequests("Vous avez publié beaucoup de demandes aujourd'hui. Réessayez demain.");

    // Réponse d'un artisan
    public static readonly Error CannotAnswerOwnRequest = Error.Validation("Vous ne pouvez pas répondre à votre propre demande.");
    public static readonly Error NotOpen = Error.Validation("Cette demande n'est plus ouverte.");

    /// <summary>Seul l'auteur clôture ou rouvre sa demande.</summary>
    public static readonly Error NotAuthor = Error.Forbidden();
}
