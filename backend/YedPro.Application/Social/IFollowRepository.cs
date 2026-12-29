namespace YedPro.Application.Social;

/// <summary>Dépôt des abonnements aux artisans (écriture).</summary>
public interface IFollowRepository
{
    /// <summary>L'utilisateur existe et a un profil artisan (on ne suit que des artisans).</summary>
    Task<bool> IsArtisanAsync(Guid userId, CancellationToken ct = default);

    Task<bool> ExistsAsync(Guid followerId, Guid artisanId, CancellationToken ct = default);
    Task<Follow?> GetAsync(Guid followerId, Guid artisanId, CancellationToken ct = default);
    void Add(Follow follow);
    void Remove(Follow follow);
}
