namespace YedPro.Application.Artisans.Commands;

/// <summary>
/// Visite d'un profil artisan, comptée une fois par visiteur et par jour (heure de Tunis).
/// Visiteur connecté : son id ; anonyme : empreinte (IP + navigateur) hachée par le domaine.
/// </summary>
public sealed record RecordProfileViewCommand(Guid ArtisanId, Guid? ViewerId, string? AnonymousFingerprint) : ICommand;

internal sealed class RecordProfileViewHandler(IProfileViewRepository views, TimeProvider clock)
    : ICommandHandler<RecordProfileViewCommand>
{
    public async Task<Result<Unit>> Handle(RecordProfileViewCommand cmd, CancellationToken ct)
    {
        var view = ProfileView.Record(cmd.ArtisanId, ProfileView.VisitorKeyFor(cmd.ViewerId, cmd.AnonymousFingerprint),
            clock.GetUtcNow().UtcDateTime);
        await views.AddIfAbsentAsync(view, ct);
        return Unit.Value;
    }
}
