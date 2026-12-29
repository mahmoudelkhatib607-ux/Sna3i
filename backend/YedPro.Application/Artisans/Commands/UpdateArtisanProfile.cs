namespace YedPro.Application.Artisans.Commands;

/// <summary>L'artisan met à jour son propre profil (urgence, ville et métiers seulement s'ils sont fournis).</summary>
public sealed record UpdateArtisanProfileCommand(
    Guid UserId,
    Guid ArtisanId,
    string? Bio,
    int YearsExperience,
    int? CityId,
    Availability Availability,
    IReadOnlyCollection<int>? TradeIds,
    bool? AcceptsUrgent) : ICommand;

internal sealed class UpdateArtisanProfileHandler(IArtisanProfileRepository profiles)
    : ICommandHandler<UpdateArtisanProfileCommand>
{
    public async Task<Result<Unit>> Handle(UpdateArtisanProfileCommand cmd, CancellationToken ct)
    {
        if (cmd.UserId != cmd.ArtisanId) return ArtisanErrors.NotProfileOwner;

        var profile = await profiles.GetWithTradesAndAccountAsync(cmd.ArtisanId, ct);
        if (profile is null) return ArtisanErrors.NotFound;

        profile.UpdateDetails(cmd.Bio, cmd.YearsExperience, cmd.Availability, cmd.AcceptsUrgent, cmd.CityId, cmd.TradeIds);
        return Unit.Value;
    }
}
