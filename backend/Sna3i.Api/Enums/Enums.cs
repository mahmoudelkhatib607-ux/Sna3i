namespace Sna3i.Api.Enums;

/// <summary>Disponibilité affichée sur le profil artisan.</summary>
public enum Availability
{
    Available = 0, // disponible
    Busy = 1       // occupé
}

/// <summary>Cycle de vie d'un devis.</summary>
public enum QuoteStatus
{
    Pending = 0,  // en attente
    Accepted = 1, // accepté
    Rejected = 2, // refusé
    InProgress = 3, // travaux en cours
    Completed = 4   // travaux terminés (ouvre l'avis vérifié)
}

/// <summary>Déclencheurs de notification (cf. CDC §4.9).</summary>
public enum NotificationType
{
    Message = 0,
    Quote = 1,
    Review = 2,
    Follow = 3,
    Verification = 4,
    Mention = 5,      // @mention dans une publication ou un commentaire
    JobRequest = 6,   // demande de travaux
    Appointment = 7,  // rendez-vous
    Social = 8        // réaction, commentaire ou partage sur une publication
}

/// <summary>Réactions façon Facebook sur une publication.</summary>
public enum ReactionType
{
    Like = 0,   // J'aime
    Love = 1,   // J'adore
    Bravo = 2,  // Bravo
    Haha = 3,
    Wow = 4,
    Sad = 5
}

public enum ReportTargetType
{
    Post = 0,
    User = 1,
    Comment = 2
}

public enum ReportStatus
{
    Open = 0,
    Resolved = 1,  // mesure prise (contenu supprimé, compte suspendu)
    Dismissed = 2  // signalement rejeté
}

/// <summary>Demande de travaux publiée par un client.</summary>
public enum JobRequestStatus
{
    Open = 0,      // ouverte : les artisans du métier peuvent répondre
    Assigned = 1,  // un devis a été accepté
    Closed = 2     // clôturée (travaux terminés ou annulée par le client)
}

public enum AppointmentStatus
{
    Requested = 0, // demandé par le client, en attente de l'artisan
    Confirmed = 1,
    Declined = 2,  // refusé par l'artisan
    Cancelled = 3  // annulé par l'un ou l'autre
}

/// <summary>Pièces justificatives de vérification (stockées hors du dossier public).</summary>
public enum DocumentType
{
    CinFront = 0,  // CIN recto
    CinBack = 1,   // CIN verso
    Patente = 2,   // patente / registre
    Other = 3
}

public enum DocumentStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2
}
