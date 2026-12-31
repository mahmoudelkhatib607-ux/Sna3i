namespace YedPro.Application.Moderation;

/// <summary>Dépôt de l'agrégat Signalement (écriture).</summary>
public interface IReportRepository
{
    Task<Report?> GetAsync(Guid id, CancellationToken ct = default);
    void Add(Report report);

    /// <summary>Un mot interdit a déjà été repéré sur ce contenu, et la décision n'est pas prise.</summary>
    Task<bool> HasOpenAutomaticReportAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default);

    /// <summary>Cette personne a-t-elle déjà un signalement ouvert sur cette cible ? (un seul à la fois)</summary>
    Task<bool> HasOpenReportAsync(Guid reporterId, ReportTargetType targetType, Guid targetId, CancellationToken ct = default);

    /// <summary>Signalements encore ouverts sur une cible (une décision les clôt tous).</summary>
    Task<IReadOnlyList<Report>> GetOpenOnTargetAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default);
}
