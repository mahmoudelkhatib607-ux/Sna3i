namespace YedPro.Application.Marketplace.Commands;

/// <summary>Met un article en vente ; renvoie l'identifiant de l'annonce.</summary>
public sealed record PublishListingCommand(Guid SellerId, ListingContent Content) : ICommand<Guid>;

/// <summary>Le vendeur modifie son annonce.</summary>
public sealed record EditListingCommand(Guid SellerId, Guid ListingId, ListingContent Content) : ICommand;

/// <summary>Le vendeur marque l'article disponible, réservé ou vendu.</summary>
public sealed record ChangeListingStatusCommand(Guid SellerId, Guid ListingId, ListingStatus Status) : ICommand;

/// <summary>Le vendeur supprime son annonce.</summary>
public sealed record DeleteListingCommand(Guid SellerId, Guid ListingId) : ICommand;

internal sealed class ManageListingHandler(IListingRepository listings, TimeProvider clock)
    : ICommandHandler<PublishListingCommand, Guid>, ICommandHandler<EditListingCommand>,
      ICommandHandler<ChangeListingStatusCommand>, ICommandHandler<DeleteListingCommand>
{
    public async Task<Result<Guid>> Handle(PublishListingCommand cmd, CancellationToken ct)
    {
        if (!await listings.CityExistsAsync(cmd.Content.CityId, ct)) return ListingErrors.UnknownCity;
        if (!await listings.IsCategoryOpenAsync(cmd.Content.CategoryId, ct)) return ListingErrors.UnknownCategory;
        var now = clock.GetUtcNow().UtcDateTime;
        var publishedLast24h = await listings.CountPublishedSinceAsync(cmd.SellerId, now.AddDays(-1), ct);
        var listing = Listing.Publish(cmd.SellerId, cmd.Content, publishedLast24h, now);
        if (listing.IsFailure) return listing.Error;

        listings.Add(listing.Value);
        return listing.Value.Id;
    }

    public async Task<Result<Unit>> Handle(EditListingCommand cmd, CancellationToken ct)
    {
        var listing = await listings.GetAsync(cmd.ListingId, ct);
        if (listing is null) return Error.NotFound();
        if (!listing.IsSoldBy(cmd.SellerId)) return ListingErrors.NotSeller;
        if (!await listings.CityExistsAsync(cmd.Content.CityId, ct)) return ListingErrors.UnknownCity;
        // Une annonce peut rester dans un rayon masqué depuis.
        if (cmd.Content.CategoryId != listing.CategoryId && !await listings.IsCategoryOpenAsync(cmd.Content.CategoryId, ct))
            return ListingErrors.UnknownCategory;
        return listing.EditBy(cmd.SellerId, cmd.Content, clock.GetUtcNow().UtcDateTime).ToUnit();
    }

    public async Task<Result<Unit>> Handle(ChangeListingStatusCommand cmd, CancellationToken ct)
    {
        var listing = await listings.GetAsync(cmd.ListingId, ct);
        if (listing is null) return Error.NotFound();
        return listing.ChangeStatusBy(cmd.SellerId, cmd.Status).ToUnit();
    }

    public async Task<Result<Unit>> Handle(DeleteListingCommand cmd, CancellationToken ct)
    {
        var listing = await listings.GetAsync(cmd.ListingId, ct);
        if (listing is null) return Error.NotFound();
        if (!listing.IsSoldBy(cmd.SellerId)) return ListingErrors.NotSeller;
        listings.Remove(listing);
        return Unit.Value;
    }
}
