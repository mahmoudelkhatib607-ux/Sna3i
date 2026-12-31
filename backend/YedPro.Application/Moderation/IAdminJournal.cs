namespace YedPro.Application.Moderation;

/// <summary>Historique du back-office : chaque décision d'un administrateur y ajoute une ligne. On n'y change jamais rien.</summary>
public interface IAdminJournal
{
    /// <summary>Ajoute une ligne (enregistrée avec la commande). Le nom du compte concerné est recopié.</summary>
    Task WriteAsync(Guid adminId, AdminActionKind kind, Guid? userId, string? subject, string? reason, CancellationToken ct = default);

    void Add(AdminAction action);
}
