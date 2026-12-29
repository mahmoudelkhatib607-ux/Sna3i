namespace YedPro.Application.Social;

/// <summary>Dépôt des stories (écriture).</summary>
public interface IStoryRepository
{
    void Add(Story story);
}
