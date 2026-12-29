namespace YedPro.Application.JobRequests;

/// <summary>
/// Accès des demandes de travaux à la messagerie (autre contexte) : la réponse d'un artisan ouvre ou retrouve
/// la conversation avec le client et y dépose la carte « demande de travaux » suivie de son message.
/// </summary>
public interface IJobResponseMessaging
{
    /// <summary>
    /// Retrouve (ou ouvre) la conversation du client avec l'artisan, y ajoute la carte de la demande puis le message
    /// (10 ms plus tard) et la remonte en tête de liste. Enregistré avec la commande ; renvoie l'identifiant de la conversation.
    /// </summary>
    Task<Guid> PostResponseAsync(Guid clientId, Guid artisanId, Guid jobRequestId, string message, DateTime nowUtc,
        CancellationToken ct = default);

    /// <summary>Carte de la demande puis message de l'artisan, tels qu'enregistrés (pour le temps réel).</summary>
    Task<IReadOnlyList<MessageDto>> GetResponseMessagesAsync(Guid conversationId, Guid artisanId, Guid jobRequestId,
        CancellationToken ct = default);
}
