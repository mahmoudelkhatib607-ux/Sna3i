namespace YedPro.Application.Messaging;

/// <summary>Refus des cas d'utilisation de la messagerie (règles de l'agrégat : <see cref="ConversationErrors"/>).</summary>
public static class MessagingErrors
{
    /// <summary>L'un des deux participants a bloqué l'autre.</summary>
    public static readonly Error Blocked = ConversationErrors.Blocked;

    /// <summary>Contact d'un utilisateur qui n'existe pas ou n'est pas artisan.</summary>
    public static readonly Error ArtisanNotFound = Error.NotFound("Artisan introuvable.");

    /// <summary>Ouverture d'une conversation avec quelqu'un qu'on a bloqué ou qui nous a bloqué.</summary>
    public static readonly Error CannotContact = Error.Forbidden("Vous ne pouvez pas contacter cette personne.");

    /// <summary>Historique « avant tel message » : message inconnu dans cette conversation.</summary>
    public static readonly Error UnknownReferenceMessage = Error.Validation("Message de référence introuvable.");
}
