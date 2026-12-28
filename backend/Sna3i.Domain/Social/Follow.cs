namespace Sna3i.Domain.Social;

/// <summary>Abonnement d'un utilisateur à un artisan (déclenche "nouvel abonné").</summary>
public class Follow
{
    public Guid FollowerId { get; set; }
    public ApplicationUser Follower { get; set; } = null!;
    public Guid ArtisanId { get; set; }
    public ApplicationUser Artisan { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
