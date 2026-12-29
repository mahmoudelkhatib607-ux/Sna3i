namespace YedPro.Application.Social.Commands;

/// <summary>Publier une story (média déjà téléversé), visible 24 h.</summary>
public sealed record PublishStoryCommand(Guid AuthorId, string? MediaUrl, string? Caption) : ICommand<StoryDto>;

internal sealed class PublishStoryHandler(IStoryRepository stories, ISocialDirectory directory, TimeProvider clock)
    : ICommandHandler<PublishStoryCommand, StoryDto>
{
    public async Task<Result<StoryDto>> Handle(PublishStoryCommand cmd, CancellationToken ct)
    {
        var published = Story.Publish(cmd.AuthorId, cmd.MediaUrl, cmd.Caption, clock.GetUtcNow().UtcDateTime);
        if (published.IsFailure) return published.Error;
        stories.Add(published.Value);

        var story = published.Value;
        var author = await directory.GetCardAsync(cmd.AuthorId, ct);
        return new StoryDto(story.Id, cmd.AuthorId, author.FullName, author.AvatarUrl,
            story.MediaUrl, story.Caption, story.CreatedAt, story.ExpiresAt);
    }
}
