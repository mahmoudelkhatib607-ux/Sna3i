namespace YedPro.Domain.Social;

/// <summary>
/// Photo (ou vidéo) rattachée à une publication (stockage objet en prod ; URL ici). Fait partie de l'agrégat <see cref="Post"/>.
/// Constructeur et setters <see cref="Url"/> / <see cref="SortOrder"/> publics : écrits par le jeu de démo (<c>DemoSeeder</c>).
/// </summary>
public class PostPhoto
{
    /// <summary>EF Core et jeu de démo : une photo s'ajoute par <see cref="Post.Publish"/> ou <see cref="Post.AddPhotos"/>.</summary>
    public PostPhoto() { }

    /// <summary>Fixé dès la création : une photo ajoutée à une publication déjà enregistrée doit être déclarée nouvelle.</summary>
    public Guid Id { get; private set; } = Guid.NewGuid();
    public Guid PostId { get; private set; }
    public Post Post { get; private set; } = null!;
    public string Url { get; set; } = string.Empty;
    public int SortOrder { get; set; }

    internal static PostPhoto Create(Guid postId, string url, int sortOrder) => new()
    {
        Id = Guid.NewGuid(),
        PostId = postId,
        Url = url,
        SortOrder = sortOrder
    };
}
