namespace YedPro.Domain.Artisans;

/// <summary>Réalisation « avant / après » du portfolio : deux photos déjà téléversées sur la plateforme.</summary>
public sealed class PortfolioItem : Entity<Guid>
{
    /// <summary>Nombre maximal de réalisations par artisan.</summary>
    public const int MaxPerArtisan = 60;

    private PortfolioItem() { } // EF Core

    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;
    public string Title { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public string BeforeUrl { get; private set; } = string.Empty;
    public string AfterUrl { get; private set; } = string.Empty;
    public DateTime CreatedAt { get; private set; }

    /// <summary>
    /// L'artisan ajoute une réalisation : les deux photos doivent venir de nos téléversements (/uploads/),
    /// puis le portfolio ne doit pas être plein (<paramref name="existingCount"/> réalisations déjà publiées).
    /// Titre et description sont nettoyés (description vide = aucune).
    /// </summary>
    public static Result<PortfolioItem> Create(Guid artisanId, string title, string? description,
        string beforeUrl, string afterUrl, int existingCount, DateTime nowUtc)
    {
        if (!IsUploadUrl(beforeUrl) || !IsUploadUrl(afterUrl)) return ArtisanErrors.InvalidPortfolioPhotos;
        if (existingCount >= MaxPerArtisan) return ArtisanErrors.PortfolioFull;

        return new PortfolioItem
        {
            Id = Guid.NewGuid(),
            ArtisanId = artisanId,
            Title = title.Trim(),
            Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
            BeforeUrl = beforeUrl,
            AfterUrl = afterUrl,
            CreatedAt = nowUtc
        };
    }

    /// <summary>Seul l'artisan auteur peut retirer sa réalisation.</summary>
    public bool IsOwnedBy(Guid artisanId) => ArtisanId == artisanId;

    /// <summary>Adresse http(s) absolue d'un fichier téléversé sur la plateforme (chemin /uploads/…).</summary>
    public static bool IsUploadUrl(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == "https" || u.Scheme == "http")
        && u.AbsolutePath.StartsWith("/uploads/", StringComparison.Ordinal);
}
