namespace YedPro.Application.Social.Commands;

/// <summary>Commenter une publication visible, ou répondre à l'un de ses commentaires (<paramref name="ReplyToId"/>).</summary>
public sealed record CommentOnPostCommand(Guid UserId, Guid PostId, string Body, Guid? ReplyToId = null) : ICommand<CommentDto>;

internal sealed class CommentOnPostHandler(IPostRepository posts, IBlockingRules blocking, ISocialDirectory directory, TimeProvider clock)
    : ICommandHandler<CommentOnPostCommand, CommentDto>
{
    public async Task<Result<CommentDto>> Handle(CommentOnPostCommand cmd, CancellationToken ct)
    {
        var post = await posts.GetVisibleAsync(cmd.PostId, cmd.UserId, ct);
        if (post is null) return SocialErrors.PostNotFound;

        PostComment? replyTo = null;
        if (cmd.ReplyToId is { } replyToId)
        {
            replyTo = await posts.GetCommentAsync(cmd.PostId, replyToId, ct);
            if (replyTo is null || await blocking.IsBlockedEitherWayAsync(cmd.UserId, replyTo.UserId, ct))
                return SocialErrors.CommentNotFound;
        }

        var added = post.AddComment(cmd.UserId, cmd.Body, clock.GetUtcNow().UtcDateTime, replyTo);
        if (added.IsFailure) return added.Error;
        posts.AddComment(added.Value);

        var comment = added.Value;
        var author = await directory.GetCardAsync(cmd.UserId, ct);
        return new CommentDto(comment.Id, cmd.UserId, author.FullName, comment.Body, comment.CreatedAt)
        {
            UserAvatarUrl = author.AvatarUrl,
            ParentId = comment.ParentId
        };
    }
}

/// <summary>Supprimer un commentaire et ses réponses : son auteur, l'auteur de la publication ou un administrateur.</summary>
public sealed record DeleteCommentCommand(Guid UserId, Guid PostId, Guid CommentId, bool IsModerator) : ICommand;

internal sealed class DeleteCommentHandler(IPostRepository posts) : ICommandHandler<DeleteCommentCommand>
{
    public async Task<Result<Unit>> Handle(DeleteCommentCommand cmd, CancellationToken ct)
    {
        var comment = await posts.GetCommentAsync(cmd.PostId, cmd.CommentId, ct);
        if (comment is null) return SocialErrors.CommentNotFound;

        var replies = await posts.GetRepliesAsync(comment.Id, ct);
        var removed = comment.Post.RemoveComment(comment, replies, cmd.UserId, cmd.IsModerator);
        if (removed.IsFailure) return removed.Error;

        posts.RemoveComments([comment, .. replies]);
        return Unit.Value;
    }
}
