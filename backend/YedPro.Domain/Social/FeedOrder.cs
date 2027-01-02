namespace YedPro.Domain.Social;

/// <summary>Lien entre le lecteur et une publication, du plus proche au plus lointain.</summary>
public enum FeedProximity
{
    Followed = 0,    // la sienne, ou celle d'un artisan qu'il suit
    City = 1,        // sa délégation
    Governorate = 2, // son gouvernorat
    Elsewhere = 3
}

/// <summary>Publication récente à placer dans le fil.</summary>
public sealed record FeedCandidate(Guid PostId, Guid AuthorId, FeedProximity Proximity);

/// <summary>Ordre des publications récentes dans le fil d'un lecteur connecté.</summary>
public static class FeedOrder
{
    /// <summary>
    /// Les plus proches d'abord ; à proximité égale, l'ordre reçu (la plus récente d'abord) est gardé. Deux publications d'un même
    /// auteur ne se suivent pas tant qu'un autre auteur peut passer entre elles.
    /// </summary>
    public static IReadOnlyList<Guid> Arrange(IEnumerable<FeedCandidate> newestFirst)
    {
        var waiting = new LinkedList<FeedCandidate>(newestFirst.OrderBy(c => c.Proximity));
        var arranged = new List<Guid>(waiting.Count);
        Guid? lastAuthor = null;
        while (waiting.First is { } first)
        {
            var next = first;
            while (next is not null && next.Value.AuthorId == lastAuthor) next = next.Next;
            next ??= first; // il ne reste que cet auteur
            arranged.Add(next.Value.PostId);
            lastAuthor = next.Value.AuthorId;
            waiting.Remove(next);
        }
        return arranged;
    }
}
