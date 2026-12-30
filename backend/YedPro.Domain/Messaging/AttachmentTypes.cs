namespace YedPro.Domain.Messaging;

/// <summary>
/// Types de pièce jointe d'un message (<see cref="Message.AttachmentType"/>), tels que stockés et lus par le front.
/// Sans type (ou type inconnu), une pièce jointe est affichée comme une photo.
/// </summary>
public static class AttachmentTypes
{
    public const string Image = "image";
    public const string Audio = "audio";
    public const string Video = "video";
    /// <summary>Position partagée.</summary>
    public const string Location = "location";
    /// <summary>Publication partagée : AttachmentUrl = identifiant de la publication.</summary>
    public const string Post = "post";
    /// <summary>Carte « demande de travaux » : créée seulement par la réponse d'un artisan à une demande.</summary>
    public const string JobRequest = "job";
    /// <summary>Carte « annonce » de la marketplace : créée seulement quand un acheteur écrit au vendeur.</summary>
    public const string Listing = "listing";
    /// <summary>Trace d'un appel audio / vidéo : AttachmentUrl = "{kind}|{secondes|missed}".</summary>
    public const string Call = "call";
}
