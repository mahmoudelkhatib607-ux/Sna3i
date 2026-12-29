namespace YedPro.Domain.Messaging;

/// <summary>Règles de la messagerie non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class ConversationErrors
{
    /// <summary>Seuls le client et l'artisan de la conversation y lisent et y écrivent (403 sans message).</summary>
    public static readonly Error NotParticipant = Error.Forbidden();

    public static readonly Error SelfContact = Error.Validation("Impossible de se contacter soi-même.");
    public static readonly Error EmptyMessage = Error.Validation("Message vide.");

    /// <summary>L'un des deux participants a bloqué l'autre.</summary>
    public static readonly Error Blocked = Error.Forbidden("Vous ne pouvez plus écrire dans cette conversation.");

    /// <summary>Les cartes « demande de travaux » ne sont créées que par la réponse d'un artisan à une demande.</summary>
    public static readonly Error AttachmentNotAllowed = Error.Validation("Type de pièce jointe non autorisé.");

    public static readonly Error SharedPostNotFound = Error.Validation("Publication introuvable.");
}
