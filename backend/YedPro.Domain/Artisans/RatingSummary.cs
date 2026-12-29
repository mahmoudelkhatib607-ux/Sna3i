namespace YedPro.Domain.Artisans;

/// <summary>
/// Note moyenne (arrondie au dixième) et nombre d'avis visibles d'un artisan, affichés sur son profil.
/// Calculée à partir des avis non masqués, pour que les compteurs correspondent à la liste des avis.
/// </summary>
public sealed record RatingSummary
{
    public static readonly RatingSummary None = new(0, 0);

    private RatingSummary(double average, int count)
    {
        Average = average;
        Count = count;
    }

    public double Average { get; }
    public int Count { get; }

    /// <summary>À partir de la somme et du nombre des notes visibles (aucun avis : 0).</summary>
    public static RatingSummary FromTotals(long ratingSum, int count)
    {
        if (count < 0 || ratingSum < 0) throw new DomainException("Totaux de notes invalides.");
        return count == 0 ? None : new RatingSummary(Math.Round((double)ratingSum / count, 1), count);
    }

    /// <summary>Résumé des notes visibles existantes complété par une nouvelle note.</summary>
    public static RatingSummary WithNewRating(long existingSum, int existingCount, int rating) =>
        FromTotals(existingSum + rating, existingCount + 1);
}
