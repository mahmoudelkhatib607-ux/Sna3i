namespace YedPro.Application.Artisans.Commands;

/// <summary>L'artisan ajoute une réalisation « avant / après » (photos et vidéos déjà téléversées).</summary>
public sealed record AddPortfolioItemCommand(Guid ArtisanId, string Title, string? Description, string BeforeUrl, string AfterUrl,
    IReadOnlyCollection<string>? MoreBefore = null, IReadOnlyCollection<string>? MoreAfter = null)
    : ICommand<PortfolioItemDto>;

internal sealed class AddPortfolioItemHandler(IPortfolioRepository portfolio, IUploadedMedia media, TimeProvider clock)
    : ICommandHandler<AddPortfolioItemCommand, PortfolioItemDto>
{
    public async Task<Result<PortfolioItemDto>> Handle(AddPortfolioItemCommand cmd, CancellationToken ct)
    {
        var existing = await portfolio.CountByArtisanAsync(cmd.ArtisanId, ct);
        if (media.CanonicalAll([cmd.BeforeUrl, .. cmd.MoreBefore ?? []]) is not { } before
            || media.CanonicalAll([cmd.AfterUrl, .. cmd.MoreAfter ?? []]) is not { } after) return ArtisanErrors.InvalidPortfolioPhotos;

        var created = PortfolioItem.Create(cmd.ArtisanId, cmd.Title, cmd.Description, before[0], after[0],
            existing, clock.GetUtcNow().UtcDateTime, before.Skip(1).ToArray(), after.Skip(1).ToArray());
        if (created.IsFailure) return created.Error;

        var item = created.Value;
        portfolio.Add(item);
        return new PortfolioItemDto(item.Id, item.Title, item.Description, item.BeforeUrl, item.AfterUrl, item.CreatedAt, item.MoreBefore, item.MoreAfter);
    }
}

/// <summary>L'artisan retire une de ses réalisations.</summary>
public sealed record RemovePortfolioItemCommand(Guid ArtisanId, Guid ItemId) : ICommand;

internal sealed class RemovePortfolioItemHandler(IPortfolioRepository portfolio) : ICommandHandler<RemovePortfolioItemCommand>
{
    public async Task<Result<Unit>> Handle(RemovePortfolioItemCommand cmd, CancellationToken ct)
    {
        var item = await portfolio.GetAsync(cmd.ItemId, ct);
        // La réalisation d'un autre artisan est introuvable pour l'appelant.
        if (item is null || !item.IsOwnedBy(cmd.ArtisanId)) return ArtisanErrors.NotFound;

        portfolio.Remove(item);
        return Unit.Value;
    }
}
