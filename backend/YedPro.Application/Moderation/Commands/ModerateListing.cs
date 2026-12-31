namespace YedPro.Application.Moderation.Commands;

/// <summary>
/// L'administrateur retire une annonce de la marketplace, avec un motif envoyé au vendeur. Les signalements ouverts
/// sur cette annonce sont traités.
/// </summary>
public sealed record WithdrawListingCommand(Guid AdminId, Guid ListingId, string? Reason) : ICommand;

/// <summary>L'administrateur remet en ligne une annonce retirée.</summary>
public sealed record RestoreListingCommand(Guid AdminId, Guid ListingId) : ICommand;

internal sealed class ModerateListingHandler(IListingRepository listings, IReportRepository reports, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<WithdrawListingCommand>, ICommandHandler<RestoreListingCommand>
{
    public async Task<Result<Unit>> Handle(WithdrawListingCommand cmd, CancellationToken ct)
    {
        var listing = await listings.GetAsync(cmd.ListingId, ct);
        if (listing is null) return Error.NotFound();

        var now = clock.GetUtcNow().UtcDateTime;
        var withdrawn = listing.WithdrawByAdmin(cmd.Reason, now);
        if (withdrawn.IsFailure) return withdrawn.Error;

        foreach (var report in await reports.GetOpenOnTargetAsync(ReportTargetType.Listing, listing.Id, ct))
            report.Close(ReportDecision.DeleteContent, now);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.ListingWithdrawn, listing.SellerId, listing.Title, listing.WithdrawalReason, ct);
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(RestoreListingCommand cmd, CancellationToken ct)
    {
        var listing = await listings.GetAsync(cmd.ListingId, ct);
        if (listing is null) return Error.NotFound();

        var restored = listing.RestoreByAdmin(clock.GetUtcNow().UtcDateTime);
        if (restored.IsFailure) return restored.Error;

        await journal.WriteAsync(cmd.AdminId, AdminActionKind.ListingRestored, listing.SellerId, listing.Title, null, ct);
        return Unit.Value;
    }
}
