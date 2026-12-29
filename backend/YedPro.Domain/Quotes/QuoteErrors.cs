namespace YedPro.Domain.Quotes;

/// <summary>Règles métier des devis non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class QuoteErrors
{
    public static readonly Error InvalidVatRate = Error.Validation("Taux de TVA invalide (0, 7, 13 ou 19 %).");
    public static readonly Error LineWithoutLabel = Error.Validation("Chaque ligne doit avoir un libellé.");
    public static readonly Error InvalidLineAmount = Error.Validation("Montant de ligne invalide.");
    public static readonly Error TotalMustBePositive = Error.Validation("Le total du devis doit être supérieur à 0.");
    public static readonly Error AlreadyAnswered = Error.Validation("Devis déjà traité.");
    public static readonly Error Cancelled = Error.Validation("L'artisan a annulé ce devis.");
    public static readonly Error NoLongerEditable = Error.Validation("Ce devis ne peut plus être modifié.");
    /// <summary>Le client répond à une version que l'artisan a remplacée entre-temps.</summary>
    public static readonly Error Changed = Error.Conflict("Ce devis vient d'être modifié. Relisez la nouvelle version avant de répondre.");
    public static readonly Error Expired = Error.Validation("Ce devis a expiré. Demandez à l'artisan de vous en envoyer un nouveau.");
    public static readonly Error InvalidTransition = Error.Validation("Ce changement de statut n'est pas possible.");

    /// <summary>Seul le client de la conversation répond ; seul l'artisan émetteur fait avancer les travaux.</summary>
    public static readonly Error NotAllowed = Error.Forbidden();
}
