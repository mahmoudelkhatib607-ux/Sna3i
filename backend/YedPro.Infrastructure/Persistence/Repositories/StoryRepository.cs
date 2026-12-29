namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class StoryRepository(AppDbContext db) : IStoryRepository
{
    public void Add(Story story) => db.Stories.Add(story);
}
