namespace YedPro.Domain.Moderation;

/// <summary>Règles du dépôt des pièces justificatives (messages renvoyés au client et traduits côté Angular).</summary>
public static class VerificationErrors
{
    public static readonly Error NotFound = Error.NotFound();
    public static readonly Error MissingFile = Error.Validation("Fichier manquant.");
    public static readonly Error FileTooLarge = Error.Validation("Fichier trop volumineux (8 Mo max).");
    public static readonly Error UnknownType = Error.Validation("Type de pièce inconnu.");
    public static readonly Error UnsupportedFormat = Error.Validation("Format non accepté : JPG, PNG, WEBP ou PDF.");
    public static readonly Error TooManyDocuments = Error.Validation("Nombre maximal de pièces atteint.");
    public static readonly Error ApprovedCannotBeRemoved = Error.Validation("Une pièce validée ne peut pas être retirée.");
}
