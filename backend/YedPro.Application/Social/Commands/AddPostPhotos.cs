namespace YedPro.Application.Social.Commands;

/// <summary>L'auteur ajoute des médias (déjà téléversés) à sa publication, à la suite des existants.</summary>
public sealed record AddPostPhotosCommand(Guid UserId, Guid PostId, IReadOnlyList<string> Urls) : ICommand<PostPhotosAddedDto>;

internal sealed class AddPostPhotosHandler(IPostRepository posts) : ICommandHandler<AddPostPhotosCommand, PostPhotosAddedDto>
{
    public async Task<Result<PostPhotosAddedDto>> Handle(AddPostPhotosCommand cmd, CancellationToken ct)
    {
        var post = await posts.GetWithPhotosAsync(cmd.PostId, ct);
        if (post is null) return SocialErrors.PostNotFound;

        var added = post.AddPhotos(cmd.UserId, cmd.Urls);
        if (added.IsFailure) return added.Error;

        posts.AddPhotos(added.Value);
        return new PostPhotosAddedDto(cmd.Urls);
    }
}
