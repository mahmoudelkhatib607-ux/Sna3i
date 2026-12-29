namespace YedPro.Domain.Appointments;

/// <summary>Règles de l'agenda non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class AppointmentErrors
{
    // Horaires hebdomadaires
    public static readonly Error TooManyRanges = Error.Validation("Trop de plages horaires.");
    public static readonly Error InvalidRange = Error.Validation("Plage horaire invalide (au moins une heure).");
    public static readonly Error OverlappingRanges = Error.Validation("Deux plages se chevauchent le même jour.");

    // Prise de rendez-vous
    public static readonly Error CannotBookYourself = Error.Validation("Vous ne pouvez pas prendre rendez-vous avec vous-même.");
    public static readonly Error ArtisanNotFound = Error.NotFound("Artisan introuvable.");
    public static readonly Error Blocked = Error.Forbidden("Vous ne pouvez pas prendre rendez-vous avec cette personne.");
    public static readonly Error TooManyPending = Error.Validation("Vous avez déjà 3 demandes en attente avec cet artisan.");
    public static readonly Error SlotUnavailable = Error.Conflict("Ce créneau n'est plus disponible. Choisissez-en un autre.");

    /// <summary>Le créneau a été pris entre la vérification et l'enregistrement (index unique des créneaux).</summary>
    public static readonly Error SlotJustTaken = Error.Conflict("Ce créneau vient d'être réservé. Choisissez-en un autre.");

    // Réponse et annulation
    /// <summary>Seuls le client et l'artisan du rendez-vous peuvent agir dessus.</summary>
    public static readonly Error NotParticipant = Error.Forbidden();
    public static readonly Error InPast = Error.Validation("Ce rendez-vous est passé.");
    public static readonly Error ActionNotAllowed = Error.Validation("Action impossible pour ce rendez-vous.");
}
