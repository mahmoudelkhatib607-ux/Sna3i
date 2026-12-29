namespace YedPro.Application.Artisans;

/// <summary>Dépôt des profils d'artisans (écriture).</summary>
public interface IArtisanProfileRepository
{
    /// <summary>Profil seul (note, badge…).</summary>
    Task<ArtisanProfile?> GetAsync(Guid artisanId, CancellationToken ct = default);

    /// <summary>Profil avec ses métiers et le compte de l'artisan (modification du profil).</summary>
    Task<ArtisanProfile?> GetWithTradesAndAccountAsync(Guid artisanId, CancellationToken ct = default);

    Task<bool> ExistsAsync(Guid artisanId, CancellationToken ct = default);

    void Add(ArtisanProfile profile);

    /// <summary>Compte d'un utilisateur, artisan ou non (photo de profil).</summary>
    Task<ApplicationUser?> FindAccountAsync(Guid userId, CancellationToken ct = default);
}

/// <summary>Dépôt des réalisations « avant / après » du portfolio.</summary>
public interface IPortfolioRepository
{
    Task<PortfolioItem?> GetAsync(Guid id, CancellationToken ct = default);
    Task<int> CountByArtisanAsync(Guid artisanId, CancellationToken ct = default);
    void Add(PortfolioItem item);
    void Remove(PortfolioItem item);
}

/// <summary>Visites des profils (statistiques du tableau de bord).</summary>
public interface IProfileViewRepository
{
    /// <summary>
    /// Enregistre la visite si ce visiteur n'a pas encore vu ce profil ce jour-là. Écriture immédiate
    /// et idempotente (simple compteur, hors unité de travail) : une visite simultanée déjà comptée est ignorée.
    /// </summary>
    Task AddIfAbsentAsync(ProfileView view, CancellationToken ct = default);
}
