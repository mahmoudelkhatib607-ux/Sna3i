namespace YedPro.Domain.Moderation;

/// <summary>Règles des signalements et de la modération non respectées (messages traduits côté Angular).</summary>
public static class ReportErrors
{
    public static readonly Error UnknownTargetType = Error.Validation("Type de signalement inconnu.");
    public static readonly Error ReasonRequired = Error.Validation("Motif requis.");

    /// <summary>Contenu ou compte absent (ou soi-même) : 404 sans détail.</summary>
    public static readonly Error TargetNotFound = Error.NotFound();

    public static readonly Error UnknownAction = Error.Validation("Action inconnue.");
    public static readonly Error AuthorNotFound = Error.Validation("Auteur introuvable.");
    public static readonly Error CannotSuspendSelf = Error.Validation("Vous ne pouvez pas suspendre votre propre compte.");
    public static readonly Error SuspensionReasonRequired = Error.Validation("Indiquez le motif de la suspension.");
    public static readonly Error WarningReasonRequired = Error.Validation("Écrivez le motif de l'avertissement.");
    public static readonly Error CannotWarnAdmin = Error.Validation("Impossible d'avertir un administrateur.");
    public static readonly Error UnknownDuration = Error.Validation("Durée inconnue.");
    public static readonly Error CannotSuspendAdmin = Error.Validation("Impossible de suspendre un administrateur.");
}
