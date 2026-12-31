namespace YedPro.Domain.Marketplace;

/// <summary>Règles de la marketplace non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class ListingErrors
{
    public static readonly Error UnknownCity = Error.Validation("Ville inconnue.");
    public static readonly Error UnknownCategory = Error.Validation("Catégorie inconnue.");
    public static readonly Error UnknownCondition = Error.Validation("État inconnu.");
    public static readonly Error UnknownStatus = Error.Validation("Statut inconnu.");
    public static readonly Error TitleTooShort = Error.Validation("Donnez un titre d'au moins 3 caractères.");
    public static readonly Error InvalidPrice = Error.Validation("Le prix doit être un nombre positif.");
    public static readonly Error PhotoRequired = Error.Validation("Ajoutez au moins une photo.");
    public static readonly Error TooManyPhotos = Error.Validation("Dix photos au maximum.");
    public static readonly Error InvalidPhoto = Error.Validation("Photo invalide.");

    /// <summary>Trop d'annonces publiées en 24 h.</summary>
    public static readonly Error DailyLimitReached =
        Error.TooManyRequests("Vous avez publié beaucoup d'annonces aujourd'hui. Réessayez demain.");

    public static readonly Error CannotContactSelf = Error.Validation("C'est votre propre annonce.");
    public static readonly Error AlreadySold = Error.Validation("Cet article est déjà vendu.");

    public static readonly Error Withdrawn = Error.Validation("Cette annonce a été retirée par un administrateur.");
    public static readonly Error AlreadyWithdrawn = Error.Validation("Cette annonce est déjà retirée.");
    public static readonly Error NotWithdrawn = Error.Validation("Cette annonce est déjà en ligne.");
    public static readonly Error WithdrawalReasonRequired = Error.Validation("Écrivez le motif du retrait.");

    /// <summary>Seul le vendeur modifie ou retire son annonce.</summary>
    public static readonly Error NotSeller = Error.Forbidden();
}
