using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

/// <summary>Publications valides pour les tests (événement de publication déjà consommé).</summary>
internal static class PostBuilder
{
    public static readonly DateTime Now = new(2026, 12, 29, 10, 0, 0, DateTimeKind.Utc);

    public static Post Published(Guid? authorId = null, IReadOnlyList<string>? photos = null, string description = "Salle de bain refaite")
    {
        var post = Post.Publish(authorId ?? Guid.NewGuid(), description, tradeId: 5, cityId: 1, background: null, photos, Now);
        post.ClearDomainEvents();
        return post;
    }
}
