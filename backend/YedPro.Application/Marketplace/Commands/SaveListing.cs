namespace YedPro.Application.Marketplace.Commands;

/// <summary>Enregistrer une annonce visible (idempotent).</summary>
public sealed record SaveListingCommand(Guid UserId, Guid ListingId) : ICommand;

/// <summary>Retirer une annonce de ses enregistrements (idempotent).</summary>
public sealed record UnsaveListingCommand(Guid UserId, Guid ListingId) : ICommand;

internal sealed class SaveListingHandler(IListingRepository listings, TimeProvider clock)
    : ICommandHandler<SaveListingCommand>, ICommandHandler<UnsaveListingCommand>
{
    public async Task<Result<Unit>> Handle(SaveListingCommand cmd, CancellationToken ct)
    {
        if (!await listings.IsVisibleAsync(cmd.ListingId, cmd.UserId, ct)) return Error.NotFound();
        if (await listings.FindSavedAsync(cmd.UserId, cmd.ListingId, ct) is null)
            listings.AddSaved(SavedListing.Create(cmd.UserId, cmd.ListingId, clock.GetUtcNow().UtcDateTime));
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(UnsaveListingCommand cmd, CancellationToken ct)
    {
        await listings.UnsaveAsync(cmd.UserId, cmd.ListingId, ct);
        return Unit.Value;
    }
}
