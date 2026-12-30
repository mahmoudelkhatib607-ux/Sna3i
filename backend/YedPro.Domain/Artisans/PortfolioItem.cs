namespace YedPro.Domain.Artisans;

/// <summary>Réalisation « avant / après » du portfolio : photos et vidéos déjà téléversées sur la plateforme.</summary>
public sealed class PortfolioItem : Entity<Guid>
{
    /// <summary>Nombre maximal de réalisations par artisan.</summary>
    public const int MaxPerArtisan = 60;

    /// <summary>Nombre maximal de photos ou vidéos de chaque côté (avant, après).</summary>
    public const int MaxPerSide = 10;

    private PortfolioItem() { } // EF Core

    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;
    public string Title { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public string BeforeUrl { get; private set; } = string.Empty;
    public string AfterUrl { get; private set; } = string.Empty;
    /// <summary>Autres photos ou vidéos « avant », après la principale (<see cref="BeforeUrl"/>).</summary>
    public List<string> MoreBefore { get; private set; } = [];
    /// <summary>Autres photos ou vidéos « après », après la principale (<see cref="AfterUrl"/>).</summary>
    public List<string> MoreAfter { get; private set; } = [];
    public DateTime CreatedAt { get; private set; }

    /// <summary>
    /// L'artisan ajoute une réalisation : les photos et vidéos doivent venir de nos téléversements (/uploads/),
    /// <see cref="MaxPerSide"/> au plus de chaque côté, puis le portfolio ne doit pas être plein (<paramref name="existingCount"/> réalisations déjà publiées).
    /// Titre et description sont nettoyés (description vide = aucune).
    /// </summary>
    public static Result<PortfolioItem> Create(Guid artisanId, string title, string? description,
        string beforeUrl, string afterUrl, int existingCount, DateTime nowUtc,
        IReadOnlyCollection<string>? moreBefore = null, IReadOnlyCollection<string>? moreAfter = null)
    {
        List<string> before = [beforeUrl, .. moreBefore ?? []], after = [afterUrl, .. moreAfter ?? []];
        if (!before.Concat(after).All(IsUploadUrl)) return ArtisanErrors.InvalidPortfolioPhotos;
        if (before.Count > MaxPerSide || after.Count > MaxPerSide) return ArtisanErrors.TooManyPortfolioMedia;
        if (existingCount >= MaxPerArtisan) return ArtisanErrors.PortfolioFull;

        return New(artisanId, title, description, before, after, nowUtc);
    }

    /// <summary>Jeu de démo (<c>DemoShowcase</c>) : ses photos sont livrées avec le site, pas téléversées.</summary>
    public static PortfolioItem ForDemo(Guid artisanId, string title, string? description, string beforeUrl, string afterUrl, DateTime createdAt) =>
        New(artisanId, title, description, [beforeUrl], [afterUrl], createdAt);

    private static PortfolioItem New(Guid artisanId, string title, string? description, List<string> before, List<string> after, DateTime createdAt) => new()
    {
        Id = Guid.NewGuid(),
        ArtisanId = artisanId,
        Title = title.Trim(),
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
        BeforeUrl = before[0],
        AfterUrl = after[0],
        MoreBefore = before[1..],
        MoreAfter = after[1..],
        CreatedAt = createdAt
    };

    /// <summary>Seul l'artisan auteur peut retirer sa réalisation.</summary>
    public bool IsOwnedBy(Guid artisanId) => ArtisanId == artisanId;

    /// <summary>Adresse http(s) absolue d'un fichier téléversé sur la plateforme (chemin /uploads/…).</summary>
    public static bool IsUploadUrl(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == "https" || u.Scheme == "http")
        && u.AbsolutePath.StartsWith("/uploads/", StringComparison.Ordinal);
}
