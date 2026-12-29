namespace YedPro.Application.Social.Commands;

/// <summary>Un artisan partage une publication sur son fil (partager un partage = partager l'original).</summary>
public sealed record SharePostCommand(Guid UserId, Guid PostId, string? Text) : ICommand<PostShareResultDto>;

internal sealed class SharePostHandler(IPostRepository posts, TimeProvider clock)
    : ICommandHandler<SharePostCommand, PostShareResultDto>
{
    public async Task<Result<PostShareResultDto>> Handle(SharePostCommand cmd, CancellationToken ct)
    {
        var source = await posts.GetVisibleAsync(cmd.PostId, cmd.UserId, ct);
        if (source is null) return SocialErrors.PostNotFound;

        // Partager un partage = partager l'original (le partage lui-même s'il a disparu entre-temps).
        var original = source.SharedPostId is { } originalId ? await posts.GetAsync(originalId, ct) ?? source : source;
        var share = original.ShareAs(cmd.UserId, cmd.Text, clock.GetUtcNow().UtcDateTime);
        if (share.IsFailure) return share.Error;

        posts.Add(share.Value);
        return new PostShareResultDto(share.Value.Id, original.SharesCount);
    }
}
