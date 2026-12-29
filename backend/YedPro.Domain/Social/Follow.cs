namespace YedPro.Domain.Social;

/// <summary>Abonnement d'un utilisateur à un artisan (déclenche « nouvel abonné »). Racine de son propre agrégat.</summary>
public sealed class Follow : SocialAggregateRoot
{
    private Follow() { } // EF Core

    public Guid FollowerId { get; private set; }
    public ApplicationUser Follower { get; private set; } = null!;
    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;
    public DateTime CreatedAt { get; private set; }

    /// <summary>
    /// Nouvel abonnement (l'existence de l'artisan et l'absence de doublon sont vérifiées par le cas d'utilisation).
    /// On ne peut pas se suivre soi-même.
    /// </summary>
    public static Follow Create(Guid followerId, Guid artisanId, DateTime nowUtc)
    {
        if (followerId == artisanId) throw new DomainException(SocialErrors.CannotFollowSelf.Message!);

        var follow = new Follow { FollowerId = followerId, ArtisanId = artisanId, CreatedAt = nowUtc };
        follow.Raise(new ArtisanFollowed(followerId, artisanId, nowUtc));
        return follow;
    }
}
