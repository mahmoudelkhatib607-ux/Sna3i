namespace YedPro.Application.Moderation.Commands;

public sealed record AddBannedWordCommand(Guid AdminId, string? Text, BannedWordKind Kind) : ICommand;

public sealed record RemoveBannedWordCommand(Guid AdminId, int Id) : ICommand;

public interface IBannedWordRepository
{
    Task<IReadOnlyList<BannedWord>> AllAsync(CancellationToken ct = default);
    Task<BannedWord?> GetAsync(int id, CancellationToken ct = default);
    void Add(BannedWord word);
    void Remove(BannedWord word);
}

internal sealed class ManageBannedWordsHandler(IBannedWordRepository words, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<AddBannedWordCommand>, ICommandHandler<RemoveBannedWordCommand>
{
    public async Task<Result<Unit>> Handle(AddBannedWordCommand cmd, CancellationToken ct)
    {
        var word = BannedWord.Create(cmd.Text, cmd.Kind, clock.GetUtcNow().UtcDateTime);
        if (word.IsFailure) return word.Error;
        if ((await words.AllAsync(ct)).Any(w => w.Plain == word.Value.Plain)) return BannedWordErrors.AlreadyThere;
        words.Add(word.Value);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.BannedWordAdded, null, word.Value.Text, null, ct);
        return Unit.Value;
    }

    public async Task<Result<Unit>> Handle(RemoveBannedWordCommand cmd, CancellationToken ct)
    {
        if (await words.GetAsync(cmd.Id, ct) is not { } word) return Error.NotFound();
        words.Remove(word);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.BannedWordRemoved, null, word.Text, null, ct);
        return Unit.Value;
    }
}
