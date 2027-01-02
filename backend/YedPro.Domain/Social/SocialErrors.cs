namespace YedPro.Domain.Social;

/// <summary>Règles métier du réseau social non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class SocialErrors
{
    /// <summary>Publication absente, supprimée ou invisible (auteur bloqué) : 404 standard.</summary>
    public static readonly Error PostNotFound = Error.NotFound();
    public static readonly Error CommentNotFound = Error.NotFound();

    /// <summary>Le mot demandé n'est pas un hashtag valable.</summary>
    public static readonly Error HashtagNotFound = Error.NotFound();

    /// <summary>Seul l'auteur modifie ou supprime sa publication ; un commentaire se supprime par son auteur,
    /// l'auteur de la publication ou un administrateur.</summary>
    public static readonly Error NotAllowed = Error.Forbidden();

    public const int MaxShareTextLength = 5000;
    public static readonly Error ShareTextTooLong = Error.Validation("Texte trop long.");

    public static readonly Error InvalidPhoto = Error.Validation("Photo invalide.");

    public const int MaxCommentLength = 2000;
    public static readonly Error EmptyComment = Error.Validation("Commentaire vide.");
    public static readonly Error CommentTooLong = Error.Validation("Commentaire trop long.");

    public static readonly Error UnknownReaction = Error.Validation("Réaction inconnue.");

    public static readonly Error NoPhotoFile = Error.Validation("Aucun fichier.");

    public static readonly Error StoryMediaRequired = Error.Validation("MediaUrl requis.");

    public const int MaxCaptionLength = 500;

    public static readonly Error CannotFollowSelf = Error.Validation("Impossible de se suivre soi-même.");
    public static readonly Error ArtisanNotFound = Error.NotFound("Artisan introuvable.");
}
