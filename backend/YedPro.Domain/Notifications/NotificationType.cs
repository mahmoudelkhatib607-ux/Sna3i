namespace YedPro.Domain.Notifications;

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
    Social = 8,       // réaction, commentaire ou partage sur une publication
    Moderation = 9,   // avertissement, annonce retirée ou remise par un administrateur
    Announcement = 10, // message de l'administration à tous, ou à une partie des utilisateurs
    Support = 11       // aide : nouvelle demande (équipe) ou réponse (utilisateur)
}
