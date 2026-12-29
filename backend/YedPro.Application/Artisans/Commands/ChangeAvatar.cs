namespace YedPro.Application.Artisans.Commands;

/// <summary>
/// Nouvelle photo de profil d'un utilisateur (artisan ou client) : le fichier est déjà enregistré
/// par l'Api, la commande retient son adresse.
/// </summary>
public sealed record ChangeAvatarCommand(Guid UserId, string AvatarUrl) : ICommand;

internal sealed class ChangeAvatarHandler(IArtisanProfileRepository profiles) : ICommandHandler<ChangeAvatarCommand>
{
    public async Task<Result<Unit>> Handle(ChangeAvatarCommand cmd, CancellationToken ct)
    {
        var account = await profiles.FindAccountAsync(cmd.UserId, ct);
        if (account is null) return ArtisanErrors.NotFound;

        account.ChangeAvatar(cmd.AvatarUrl);
        return Unit.Value;
    }
}
