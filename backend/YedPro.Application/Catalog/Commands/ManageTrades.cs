using YedPro.Application.Moderation;
using YedPro.Application.PublicPages;

namespace YedPro.Application.Catalog.Commands;

public sealed record AddTradeCommand(Guid AdminId, string? Name, string? NameAr) : ICommand<int>;

/// <summary>Renommer un métier, le traduire, le masquer ou le remontrer.</summary>
public sealed record ChangeTradeCommand(Guid AdminId, int Id, string? Name, string? NameAr, bool IsArchived) : ICommand;

/// <summary>Supprimer un métier que personne n'utilise.</summary>
public sealed record RemoveTradeCommand(Guid AdminId, int Id) : ICommand;

internal sealed class ManageTradesHandler(ICatalogRepository catalog, IUnitOfWork unit, IAdminJournal journal)
    : ICommandHandler<AddTradeCommand, int>, ICommandHandler<ChangeTradeCommand>, ICommandHandler<RemoveTradeCommand>
{
    public async Task<Result<int>> Handle(AddTradeCommand cmd, CancellationToken ct)
    {
        var trade = new Trade();
        var described = await DescribeAsync(trade, cmd.Name, cmd.NameAr, archived: false, ct);
        if (described.IsFailure) return described.Error;

        catalog.Add(trade);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.CatalogAdded, null, trade.Name, null, ct);
        await unit.SaveChangesAsync(ct); // le numéro est donné par la base
        return trade.Id;
    }

    public async Task<Result<Unit>> Handle(ChangeTradeCommand cmd, CancellationToken ct)
    {
        if (await catalog.GetTradeAsync(cmd.Id, ct) is not { } trade) return Error.NotFound();
        if (cmd.IsArchived && !await catalog.HasOtherVisibleTradeAsync(trade.Id, ct)) return CatalogErrors.LastOne;
        var described = await DescribeAsync(trade, cmd.Name, cmd.NameAr, cmd.IsArchived, ct);
        if (described.IsFailure) return described.Error;

        await journal.WriteAsync(cmd.AdminId, AdminActionKind.CatalogChanged, null, trade.Name, null, ct);
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(RemoveTradeCommand cmd, CancellationToken ct)
    {
        if (await catalog.GetTradeAsync(cmd.Id, ct) is not { } trade) return Error.NotFound();
        if (await catalog.IsTradeUsedAsync(trade.Id, ct)) return CatalogErrors.StillUsed;
        if (!await catalog.HasOtherVisibleTradeAsync(trade.Id, ct)) return CatalogErrors.LastOne;
        catalog.Remove(trade);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.CatalogRemoved, null, trade.Name, null, ct);
        return Unit.Value;
    }

    private async Task<Result> DescribeAsync(Trade trade, string? name, string? nameAr, bool archived, CancellationToken ct)
    {
        name = name?.Trim() ?? "";
        // Un métier livré avec l'application garde son adresse tant que son nom ne change pas.
        var slug = name == trade.Name ? trade.Slug : Slug.Of(name);
        if (await catalog.TradeNameTakenAsync(name, slug, trade.Id, ct)) return CatalogErrors.NameTaken;
        var described = trade.Describe(name, nameAr, slug, archived);
        if (described.IsSuccess) Loc.SetName(trade.Name, trade.NameAr);
        return described;
    }
}
