namespace YedPro.Application.Social.Commands;

/// <summary>Un artisan publie une réalisation (texte, métier, ville, fond coloré, médias déjà téléversés).</summary>
public sealed record PublishPostCommand(
    Guid AuthorId,
    string Description,
    int TradeId,
    int CityId,
    string? Background,
    IReadOnlyList<string>? PhotoUrls) : ICommand<PostCreatedDto>;

internal sealed class PublishPostHandler(IPostRepository posts, TimeProvider clock)
    : ICommandHandler<PublishPostCommand, PostCreatedDto>
{
    public Task<Result<PostCreatedDto>> Handle(PublishPostCommand cmd, CancellationToken ct)
    {
        var post = Post.Publish(cmd.AuthorId, cmd.Description, cmd.TradeId, cmd.CityId, cmd.Background,
            cmd.PhotoUrls, clock.GetUtcNow().UtcDateTime);
        posts.Add(post);
        return Task.FromResult<Result<PostCreatedDto>>(new PostCreatedDto(post.Id));
    }
}
