namespace YedPro.Application.Social;

/// <summary>Choix personnels sur les publications : masquées (retirées du fil) et enregistrées.</summary>
public interface IPostPreferencesRepository
{
    Task<HiddenPost?> FindHiddenAsync(Guid userId, Guid postId, CancellationToken ct = default);
    void AddHidden(HiddenPost hidden);

    /// <summary>Annule le masquage tout de suite (sans effet s'il n'existe pas).</summary>
    Task UnhideAsync(Guid userId, Guid postId, CancellationToken ct = default);

    Task<SavedPost?> FindSavedAsync(Guid userId, Guid postId, CancellationToken ct = default);
    void AddSaved(SavedPost saved);

    /// <summary>Retire des enregistrements tout de suite (sans effet si absent).</summary>
    Task UnsaveAsync(Guid userId, Guid postId, CancellationToken ct = default);
}
