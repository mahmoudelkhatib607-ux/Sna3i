namespace YedPro.Domain.Moderation;

/// <summary>
/// Signalement d'une publication, d'un commentaire, d'une annonce ou d'un utilisateur, traité par un administrateur.
/// Cycle : ouvert → traité (mesure prise : contenu supprimé, compte suspendu) ou rejeté.
/// Racine de son agrégat : toute modification passe par les méthodes métier.
/// </summary>
public sealed class Report : AggregateRoot<Guid>
{
    /// <summary>Longueur maximale du motif (« Spam », « Faux profil »…).</summary>
    public const int ReasonMaxLength = 80;
    /// <summary>Longueur maximale des précisions facultatives.</summary>
    public const int DetailsMaxLength = 1000;

    /// <summary>Motif d'un signalement automatique (le mot repéré est dans les précisions).</summary>
    public const string AutomaticReason = "Mot interdit";

    private Report() { } // EF Core

    /// <summary>Null : contenu repéré automatiquement (mot interdit).</summary>
    public Guid? ReporterId { get; private set; }
    public ApplicationUser? Reporter { get; private set; }
    public ReportTargetType TargetType { get; private set; }
    public Guid TargetId { get; private set; }
    public string Reason { get; private set; } = string.Empty;
    public string? Details { get; private set; }
    public ReportStatus Status { get; private set; } = ReportStatus.Open;
    public DateTime CreatedAt { get; private set; }
    public DateTime? ResolvedAt { get; private set; }

    /// <summary>En attente d'une décision de l'administrateur.</summary>
    public bool IsOpen => Status == ReportStatus.Open;

    /// <summary>
    /// Un utilisateur signale un contenu ou une personne : type de cible connu, motif obligatoire,
    /// et on ne se signale pas soi-même (traité comme une cible introuvable).
    /// L'existence de la cible et l'unicité du signalement ouvert sont vérifiées par le cas d'utilisation.
    /// </summary>
    public static Result<Report> File(Guid reporterId, ReportTargetType targetType, Guid targetId,
        string? reason, string? details, DateTime nowUtc)
    {
        if (!Enum.IsDefined(targetType)) return ReportErrors.UnknownTargetType;
        if (string.IsNullOrWhiteSpace(reason)) return ReportErrors.ReasonRequired;
        if (targetType == ReportTargetType.User && targetId == reporterId) return ReportErrors.TargetNotFound;

        return new Report
        {
            Id = Guid.NewGuid(),
            ReporterId = reporterId,
            TargetType = targetType,
            TargetId = targetId,
            Reason = reason.Trim(),
            Details = string.IsNullOrWhiteSpace(details) ? null : details.Trim(),
            Status = ReportStatus.Open,
            CreatedAt = nowUtc
        };
    }

    /// <summary>Contenu repéré automatiquement parce qu'il contient un mot interdit.</summary>
    public static Report FileAutomatically(ReportTargetType targetType, Guid targetId, string word, DateTime nowUtc) => new()
    {
        Id = Guid.NewGuid(),
        TargetType = targetType,
        TargetId = targetId,
        Reason = AutomaticReason,
        Details = word,
        Status = ReportStatus.Open,
        CreatedAt = nowUtc
    };

    /// <summary>
    /// Mesure demandée par l'administrateur (dismiss, delete, suspend). La suppression ne vaut que
    /// pour un contenu (publication, commentaire ou annonce) : sur un compte, ou pour toute autre action, la demande est refusée.
    /// </summary>
    public Result<ReportDecision> Decide(string? action) => action switch
    {
        "dismiss" => ReportDecision.Dismiss,
        "delete" when TargetType is ReportTargetType.Post or ReportTargetType.Comment or ReportTargetType.Listing => ReportDecision.DeleteContent,
        "suspend" => ReportDecision.SuspendAuthor,
        _ => ReportErrors.UnknownAction
    };

    /// <summary>Clôt le signalement : rejeté, ou traité si une mesure a été prise.</summary>
    public void Close(ReportDecision decision, DateTime nowUtc)
    {
        if (!IsOpen) throw new DomainException("Ce signalement est déjà traité.");
        Status = decision == ReportDecision.Dismiss ? ReportStatus.Dismissed : ReportStatus.Resolved;
        ResolvedAt = nowUtc;
    }
}
