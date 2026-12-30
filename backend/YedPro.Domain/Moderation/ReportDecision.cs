namespace YedPro.Domain.Moderation;

/// <summary>Décision de l'administrateur sur un signalement (appliquée à tous les signalements ouverts de la même cible).</summary>
public enum ReportDecision
{
    /// <summary>Signalement rejeté : rien n'est fait.</summary>
    Dismiss,
    /// <summary>Publication, commentaire ou annonce supprimé.</summary>
    DeleteContent,
    /// <summary>Auteur du contenu (ou compte signalé) suspendu.</summary>
    SuspendAuthor
}
