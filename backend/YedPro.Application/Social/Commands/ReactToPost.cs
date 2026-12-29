namespace YedPro.Application.Social.Commands;

/// <summary>Ce que demande l'utilisateur : « J'aime » en bascule, une réaction précise, ou le retrait de sa réaction.</summary>
public enum ReactionIntent
{
    ToggleLike,
    Choose,
    Remove
}

/// <summary>Réagir à une publication visible (<see cref="Reaction"/> ne sert que pour <see cref="ReactionIntent.Choose"/>).</summary>
public sealed record ReactToPostCommand(Guid UserId, Guid PostId, ReactionIntent Intent,
    ReactionType Reaction = ReactionType.Like) : ICommand<ReactionOutcome>;

/// <summary>Une réaction inconnue est refusée avant même de chercher la publication.</summary>
internal sealed class ReactToPostValidator : IValidator<ReactToPostCommand>
{
    public IEnumerable<Error> Validate(ReactToPostCommand cmd)
    {
        if (cmd.Intent == ReactionIntent.Choose && !Enum.IsDefined(cmd.Reaction))
            yield return SocialErrors.UnknownReaction;
    }
}

internal sealed class ReactToPostHandler(IPostRepository posts, TimeProvider clock)
    : ICommandHandler<ReactToPostCommand, ReactionOutcome>
{
    public async Task<Result<ReactionOutcome>> Handle(ReactToPostCommand cmd, CancellationToken ct)
    {
        var post = await posts.GetVisibleAsync(cmd.PostId, cmd.UserId, ct);
        if (post is null) return SocialErrors.PostNotFound;

        var current = await posts.GetReactionAsync(cmd.PostId, cmd.UserId, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        var change = cmd.Intent switch
        {
            ReactionIntent.ToggleLike => Result.Success(post.ToggleLike(cmd.UserId, current, now)),
            ReactionIntent.Choose => post.React(cmd.UserId, cmd.Reaction, current, now),
            _ => Result.Success(post.RemoveReaction(cmd.UserId, current, now))
        };
        if (change.IsFailure) return change.Error;

        if (change.Value.Added is { } added) posts.AddReaction(added);
        if (change.Value.Removed is { } removed) posts.RemoveReaction(removed);
        return new ReactionOutcome(post.LikesCount, change.Value.MyReaction);
    }
}
