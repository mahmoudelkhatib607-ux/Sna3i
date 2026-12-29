namespace YedPro.Domain.Reviews;

/// <summary>Règles métier des avis non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class ReviewErrors
{
    public static readonly Error SelfReview = Error.Validation("Un artisan ne peut pas se noter lui-même.");
    public static readonly Error ArtisanNotFound = Error.NotFound("Artisan introuvable.");
    public static readonly Error AlreadyReviewed = Error.Conflict("Vous avez déjà laissé un avis pour cet artisan.");
    public static readonly Error QuoteRequired =
        Error.Forbidden("Vous pourrez laisser un avis après avoir accepté un devis de cet artisan.");
    public static readonly Error InvalidRating = Error.Validation("La note doit être comprise entre 1 et 5.");

    /// <summary>Avis introuvable (réponse standard).</summary>
    public static readonly Error NotFound = Error.NotFound();
}
