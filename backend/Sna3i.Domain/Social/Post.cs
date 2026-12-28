namespace Sna3i.Domain.Social;

/// <summary>Publication (réalisation) d'un artisan (CDC §4.3 / 4.4).</summary>
public class Post
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid AuthorId { get; set; }            // artisan
    public ApplicationUser Author { get; set; } = null!;

    public string Description { get; set; } = string.Empty;

    /// <summary>Fond coloré optionnel (id de préréglage, ex. "bg1") pour les posts texte façon FB.</summary>
    public string? Background { get; set; }

    public int TradeId { get; set; }
    public Trade Trade { get; set; } = null!;

    public int CityId { get; set; }
    public City City { get; set; } = null!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Compteurs mis en cache pour l'affichage du fil.
    public int LikesCount { get; set; }
    public int CommentsCount { get; set; }
    public int SharesCount { get; set; }

    /// <summary>Publication partagée (repartage façon Facebook), sinon null.</summary>
    public Guid? SharedPostId { get; set; }
    public Post? SharedPost { get; set; }

    public ICollection<PostPhoto> Photos { get; set; } = new List<PostPhoto>();
    public ICollection<PostLike> Likes { get; set; } = new List<PostLike>();
    public ICollection<PostComment> Comments { get; set; } = new List<PostComment>();
}
