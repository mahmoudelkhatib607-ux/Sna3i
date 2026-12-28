namespace Sna3i.Domain.Social;

/// <summary>Photo rattachée à une publication (stockage objet en prod ; URL ici).</summary>
public class PostPhoto
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PostId { get; set; }
    public Post Post { get; set; } = null!;
    public string Url { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}
