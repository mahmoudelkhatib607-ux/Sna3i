using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;

namespace Sna3i.Api.Services;

/// <summary>
/// Note moyenne et nombre d'avis mis en cache sur le profil artisan : toujours recalculés
/// à partir des avis visibles (non masqués), pour que les compteurs affichés correspondent
/// à la liste des avis.
/// </summary>
public static class ReviewStats
{
    /// <summary>Recalcule le cache d'un artisan (après un nouvel avis ou un avis masqué).</summary>
    public static async Task RecomputeAsync(AppDbContext db, Guid artisanId)
    {
        var stats = await db.Reviews
            .Where(r => r.ArtisanId == artisanId && !r.IsHidden)
            .GroupBy(r => 1)
            .Select(g => new { Avg = g.Average(r => (double)r.Rating), Count = g.Count() })
            .FirstOrDefaultAsync();
        var avg = stats is null ? 0 : Math.Round(stats.Avg, 1);
        var count = stats?.Count ?? 0;
        await db.ArtisanProfiles
            .Where(p => p.UserId == artisanId)
            .ExecuteUpdateAsync(s => s
                .SetProperty(p => p.AverageRating, avg)
                .SetProperty(p => p.ReviewsCount, count));
    }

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
