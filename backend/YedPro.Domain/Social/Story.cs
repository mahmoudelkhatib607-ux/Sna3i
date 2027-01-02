namespace YedPro.Domain.Social;

/// <summary>
/// Story éphémère (24 h) — style Facebook. Constructeur et setters publics : écrits par le jeu de démo
/// (<c>DemoSeeder</c>) ; une story se crée par <see cref="Publish"/>.
/// </summary>
public class Story : AggregateRoot<Guid>
{
    /// <summary>Durée de vie d'une story.</summary>
    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(24);

    public Story() => Id = Guid.NewGuid();

    public Guid AuthorId { get; set; }
    public ApplicationUser Author { get; private set; } = null!;
    public string MediaUrl { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }

    /// <summary>Visible jusqu'à son expiration (exclue).</summary>
    public bool IsActive(DateTime nowUtc) => ExpiresAt > nowUtc;

    /// <summary>Publie une story à partir d'un média déjà téléversé (obligatoire) ; elle expire 24 h plus tard.</summary>
    public static Result<Story> Publish(Guid authorId, string? mediaUrl, string? caption, DateTime nowUtc)
    {
        if (string.IsNullOrWhiteSpace(mediaUrl)) return SocialErrors.StoryMediaRequired;
        var story = new Story
        {
            AuthorId = authorId,
            MediaUrl = mediaUrl,
            Caption = caption,
            CreatedAt = nowUtc,
            ExpiresAt = nowUtc + Lifetime
        };
        story.Raise(new StoryPublished(story.Id, caption, nowUtc));
        return story;
    }
}
