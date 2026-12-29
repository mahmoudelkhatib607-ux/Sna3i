using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries;

/// <summary>
/// Note moyenne et nombre d'avis mis en cache sur les profils, après une génération de données (en fonctionnement
/// normal, ils suivent les événements des avis) : toujours recalculés
/// à partir des avis visibles (non masqués), pour que les compteurs affichés correspondent
/// à la liste des avis.
/// </summary>
public static class ReviewStats
{
    /// <summary>Recalcule le cache de tous les artisans en une requête (après une génération de données).</summary>
    public static Task<int> RecomputeAllAsync(AppDbContext db) =>
        db.Database.ExecuteSqlRawAsync("""
            UPDATE p
            SET ReviewsCount = ISNULL(s.Cnt, 0),
                AverageRating = ISNULL(s.Avg, 0)
            FROM ArtisanProfiles p
            LEFT JOIN (
                SELECT ArtisanId, COUNT(*) AS Cnt, ROUND(AVG(CAST(Rating AS float)), 1) AS Avg
                FROM Reviews
                WHERE IsHidden = 0
                GROUP BY ArtisanId
            ) s ON s.ArtisanId = p.UserId
            """);
}
