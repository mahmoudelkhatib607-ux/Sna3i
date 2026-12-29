namespace YedPro.Application.Social.Commands;

/// <summary>L'auteur supprime sa publication (ses partages sont supprimés ou détachés).</summary>
public sealed record DeletePostCommand(Guid UserId, Guid PostId) : ICommand;

internal sealed class DeletePostHandler(IPostRepository posts) : ICommandHandler<DeletePostCommand>
{
    public async Task<Result<Unit>> Handle(DeletePostCommand cmd, CancellationToken ct)
    {
        var post = await posts.GetAsync(cmd.PostId, ct);
        if (post is null) return SocialErrors.PostNotFound;

        var allowed = post.CheckCanDelete(cmd.UserId);
        if (allowed.IsFailure) return allowed.Error;

        await posts.DeleteAsync(post, ct);
        return Unit.Value;
    }
}
