using YedPro.Application.Artisans;

namespace YedPro.Application.Moderation.Commands;

/// <summary>L'administrateur met un artisan en avant pour 7, 30 ou 90 jours : il apparaît en premier dans la recherche.</summary>
public sealed record FeatureArtisanCommand(Guid AdminId, Guid ArtisanId, int Days) : ICommand;

public sealed record StopFeaturingArtisanCommand(Guid AdminId, Guid ArtisanId) : ICommand;

internal sealed class FeatureArtisanHandler(IArtisanProfileRepository artisans, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<FeatureArtisanCommand>, ICommandHandler<StopFeaturingArtisanCommand>
{
    public async Task<Result<Unit>> Handle(FeatureArtisanCommand cmd, CancellationToken ct)
    {
        if (await artisans.GetAsync(cmd.ArtisanId, ct) is not { } profile) return Error.NotFound();
        var featured = profile.Feature(cmd.Days, clock.GetUtcNow().UtcDateTime);
        if (featured.IsFailure) return featured.Error;
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.ArtisanFeatured, cmd.ArtisanId, null, $"{cmd.Days} jours", ct);
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(StopFeaturingArtisanCommand cmd, CancellationToken ct)
    {
        if (await artisans.GetAsync(cmd.ArtisanId, ct) is not { } profile) return Error.NotFound();
        if (profile.FeaturedUntil is null) return Unit.Value;
        profile.StopFeaturing();
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.ArtisanUnfeatured, cmd.ArtisanId, null, null, ct);
        return Unit.Value;
    }
}
