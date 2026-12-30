namespace YedPro.Application.Marketplace;

/// <summary>
/// Accès de la marketplace à la messagerie (autre contexte) : écrire au vendeur ouvre ou retrouve la conversation
/// et y dépose la carte de l'annonce suivie du message.
/// </summary>
public interface IListingMessaging
{
    /// <summary>Conversation où cet acheteur a déjà écrit au vendeur pour cette annonce.</summary>
    Task<Guid?> FindInquiryAsync(Guid buyerId, Guid listingId, CancellationToken ct = default);

    /// <summary>
    /// Retrouve la conversation des deux personnes (quel que soit celui qui l'a ouverte) ou l'ouvre, puis y ajoute la carte
    /// et le message. Enregistré avec la commande ; renvoie l'identifiant de la conversation.
    /// </summary>
    Task<Guid> PostInquiryAsync(Guid buyerId, Guid sellerId, Guid listingId, string message, DateTime nowUtc,
        CancellationToken ct = default);

    /// <summary>Carte de l'annonce puis message de l'acheteur, tels qu'enregistrés (pour le temps réel).</summary>
    Task<IReadOnlyList<MessageDto>> GetInquiryMessagesAsync(Guid conversationId, Guid buyerId, Guid listingId,
        CancellationToken ct = default);
}
