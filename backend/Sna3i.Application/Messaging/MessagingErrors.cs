namespace Sna3i.Application.Messaging;

public static class MessagingErrors
{
    /// <summary>L'un des deux participants a bloqué l'autre.</summary>
    public static readonly Error Blocked = Error.Forbidden("Vous ne pouvez plus écrire dans cette conversation.");
}
