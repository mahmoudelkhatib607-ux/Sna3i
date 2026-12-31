using YedPro.Application.Moderation;

namespace YedPro.Application.Catalog.Commands;

public sealed record AddCategoryCommand(Guid AdminId, string? Name, string? NameAr, string? Icon) : ICommand<int>;

/// <summary>Renommer une catégorie d'annonces, la traduire, changer son dessin, la masquer ou la remontrer.</summary>
public sealed record ChangeCategoryCommand(Guid AdminId, int Id, string? Name, string? NameAr, string? Icon, bool IsArchived) : ICommand;

/// <summary>Supprimer une catégorie sans annonce.</summary>
public sealed record RemoveCategoryCommand(Guid AdminId, int Id) : ICommand;

internal sealed class ManageCategoriesHandler(ICatalogRepository catalog, IAdminJournal journal)
    : ICommandHandler<AddCategoryCommand, int>, ICommandHandler<ChangeCategoryCommand>, ICommandHandler<RemoveCategoryCommand>
{
    public async Task<Result<int>> Handle(AddCategoryCommand cmd, CancellationToken ct)
    {
        if (await catalog.CategoryNameTakenAsync(cmd.Name?.Trim() ?? "", exceptId: -1, ct)) return CatalogErrors.NameTaken;
        var category = ListingCategory.Create(await catalog.NextCategoryIdAsync(ct), cmd.Name, cmd.NameAr, cmd.Icon);
        if (category.IsFailure) return category.Error;

        catalog.Add(category.Value);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.CatalogAdded, null, category.Value.Name, null, ct);
        return category.Value.Id;
    }

    public async Task<Result<Unit>> Handle(ChangeCategoryCommand cmd, CancellationToken ct)
    {
        if (await catalog.GetCategoryAsync(cmd.Id, ct) is not { } category) return Error.NotFound();
        if (cmd.IsArchived && !await catalog.HasOtherVisibleCategoryAsync(category.Id, ct)) return CatalogErrors.LastOne;
        if (await catalog.CategoryNameTakenAsync(cmd.Name?.Trim() ?? "", category.Id, ct)) return CatalogErrors.NameTaken;
        var described = category.Describe(cmd.Name, cmd.NameAr, cmd.Icon, cmd.IsArchived);
        if (described.IsFailure) return described.Error;

        await journal.WriteAsync(cmd.AdminId, AdminActionKind.CatalogChanged, null, category.Name, null, ct);
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(RemoveCategoryCommand cmd, CancellationToken ct)
    {
        if (await catalog.GetCategoryAsync(cmd.Id, ct) is not { } category) return Error.NotFound();
        if (await catalog.IsCategoryUsedAsync(category.Id, ct)) return CatalogErrors.StillUsed;
        if (!await catalog.HasOtherVisibleCategoryAsync(category.Id, ct)) return CatalogErrors.LastOne;
        catalog.Remove(category);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.CatalogRemoved, null, category.Name, null, ct);
        return Unit.Value;
    }
}
