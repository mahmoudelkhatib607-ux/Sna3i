namespace YedPro.Application.Social.Commands;

/// <summary>Suivre un artisan (idempotent).</summary>
public sealed record FollowArtisanCommand(Guid FollowerId, Guid ArtisanId) : ICommand;

/// <summary>Ne plus suivre un artisan (idempotent).</summary>
public sealed record UnfollowArtisanCommand(Guid FollowerId, Guid ArtisanId) : ICommand;

/// <summary>Se suivre soi-même est refusé avant toute recherche.</summary>
internal sealed class FollowArtisanValidator : IValidator<FollowArtisanCommand>
{
    public IEnumerable<Error> Validate(FollowArtisanCommand cmd)
    {
        if (cmd.FollowerId == cmd.ArtisanId) yield return SocialErrors.CannotFollowSelf;
    }
}

internal sealed class FollowHandler(IFollowRepository follows, TimeProvider clock)
    : ICommandHandler<FollowArtisanCommand>, ICommandHandler<UnfollowArtisanCommand>
{
    public async Task<Result<Unit>> Handle(FollowArtisanCommand cmd, CancellationToken ct)
    {
        if (!await follows.IsArtisanAsync(cmd.ArtisanId, ct)) return SocialErrors.ArtisanNotFound;
        if (!await follows.ExistsAsync(cmd.FollowerId, cmd.ArtisanId, ct))
            follows.Add(Follow.Create(cmd.FollowerId, cmd.ArtisanId, clock.GetUtcNow().UtcDateTime));
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(UnfollowArtisanCommand cmd, CancellationToken ct)
    {
        var follow = await follows.GetAsync(cmd.FollowerId, cmd.ArtisanId, ct);
        if (follow is not null) follows.Remove(follow);
        return Unit.Value;
    }
}
