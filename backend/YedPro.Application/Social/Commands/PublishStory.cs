namespace YedPro.Application.Social.Commands;

/// <summary>Publier une story (média déjà téléversé), visible 24 h.</summary>
public sealed record PublishStoryCommand(Guid AuthorId, string? MediaUrl, string? Caption) : ICommand<StoryDto>;

internal sealed class PublishStoryHandler(IStoryRepository stories, ISocialDirectory directory, IUploadedMedia media, TimeProvider clock)
    : ICommandHandler<PublishStoryCommand, StoryDto>
{
    public async Task<Result<StoryDto>> Handle(PublishStoryCommand cmd, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(cmd.MediaUrl)) return SocialErrors.StoryMediaRequired;
        if (media.Canonical(cmd.MediaUrl) is not { } mediaUrl) return SocialErrors.InvalidPhoto;
        if (cmd.Caption?.Length > SocialErrors.MaxCaptionLength) return SocialErrors.ShareTextTooLong;

        var published = Story.Publish(cmd.AuthorId, mediaUrl, cmd.Caption, clock.GetUtcNow().UtcDateTime);
        if (published.IsFailure) return published.Error;
        stories.Add(published.Value);

        var story = published.Value;
        var author = await directory.GetCardAsync(cmd.AuthorId, ct);
        return new StoryDto(story.Id, cmd.AuthorId, author.FullName, author.AvatarUrl,
            story.MediaUrl, story.Caption, story.CreatedAt, story.ExpiresAt);
    }
}
