namespace YedPro.Domain.Social;

/// <summary>Hashtag présent dans le texte d'une publication (écrit par <see cref="Post"/> à partir de sa description).</summary>
public sealed class PostHashtag
{
    private PostHashtag() { } // EF Core

    public Guid PostId { get; private set; }
    public Post Post { get; private set; } = null!;

    /// <summary>Forme de comparaison : voir <see cref="Hashtags.Normalize"/>.</summary>
    public string Tag { get; private set; } = string.Empty;

    /// <summary>Forme écrite par l'auteur, pour l'affichage.</summary>
    public string Label { get; private set; } = string.Empty;

    internal static PostHashtag Create(Guid postId, Hashtag hashtag) => new()
    {
        PostId = postId,
        Tag = hashtag.Tag,
        Label = hashtag.Label
    };
}
