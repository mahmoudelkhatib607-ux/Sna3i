namespace YedPro.Domain.Moderation;

public enum ReportStatus
{
    Open = 0,
    Resolved = 1,  // mesure prise (contenu supprimé, compte suspendu)
    Dismissed = 2  // signalement rejeté
}
