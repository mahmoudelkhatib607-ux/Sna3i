namespace YedPro.Application.Social.Commands;

/// <summary>Masquer une publication de son fil (idempotent).</summary>
public sealed record HidePostCommand(Guid UserId, Guid PostId) : ICommand;

/// <summary>Annuler le masquage (idempotent).</summary>
public sealed record UnhidePostCommand(Guid UserId, Guid PostId) : ICommand;

/// <summary>Enregistrer une publication visible (idempotent).</summary>
public sealed record SavePostCommand(Guid UserId, Guid PostId) : ICommand;

/// <summary>Retirer une publication de ses enregistrements (idempotent).</summary>
public sealed record UnsavePostCommand(Guid UserId, Guid PostId) : ICommand;

internal sealed class PostPreferencesHandler(IPostRepository posts, IPostPreferencesRepository preferences, TimeProvider clock)
    : ICommandHandler<HidePostCommand>, ICommandHandler<UnhidePostCommand>,
      ICommandHandler<SavePostCommand>, ICommandHandler<UnsavePostCommand>
{
    public async Task<Result<Unit>> Handle(HidePostCommand cmd, CancellationToken ct)
    {
        // On peut masquer toute publication existante (même d'un auteur bloqué).
        if (!await posts.ExistsAsync(cmd.PostId, ct)) return SocialErrors.PostNotFound;
        if (await preferences.FindHiddenAsync(cmd.UserId, cmd.PostId, ct) is null)
            preferences.AddHidden(HiddenPost.Create(cmd.UserId, cmd.PostId, clock.GetUtcNow().UtcDateTime));
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(UnhidePostCommand cmd, CancellationToken ct)
    {
        await preferences.UnhideAsync(cmd.UserId, cmd.PostId, ct);
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(SavePostCommand cmd, CancellationToken ct)
    {
        if (!await posts.IsVisibleAsync(cmd.PostId, cmd.UserId, ct)) return SocialErrors.PostNotFound;
        if (await preferences.FindSavedAsync(cmd.UserId, cmd.PostId, ct) is null)
            preferences.AddSaved(SavedPost.Create(cmd.UserId, cmd.PostId, clock.GetUtcNow().UtcDateTime));
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(UnsavePostCommand cmd, CancellationToken ct)
    {
        await preferences.UnsaveAsync(cmd.UserId, cmd.PostId, ct);
        return Unit.Value;
    }
}
