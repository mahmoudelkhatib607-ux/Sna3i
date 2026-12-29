namespace YedPro.Application.Users.Commands;

/// <summary>Bloquer : plus de messages, d'appels ni de contenu mutuel ; les abonnements entre les deux sont retirés.</summary>
public sealed record BlockUserCommand(Guid UserId, Guid BlockedId) : ICommand;

public sealed record UnblockUserCommand(Guid UserId, Guid BlockedId) : ICommand;

internal sealed class BlockUserHandler(IUserBlockRepository blocks, IUserDirectory users, TimeProvider clock)
    : ICommandHandler<BlockUserCommand>
{
    public async Task<Result<Unit>> Handle(BlockUserCommand cmd, CancellationToken ct)
    {
        if (cmd.BlockedId == cmd.UserId) return AccountErrors.CannotBlockSelf;
        if (await users.GetFullNameAsync(cmd.BlockedId, ct) is null) return AccountErrors.NotFound;
        if (await blocks.GetAsync(cmd.UserId, cmd.BlockedId, ct) is not null) return Unit.Value; // déjà bloqué

        blocks.Add(UserBlock.Create(cmd.UserId, cmd.BlockedId, clock.GetUtcNow().UtcDateTime));
        await blocks.RemoveFollowsBetweenAsync(cmd.UserId, cmd.BlockedId, ct);
        return Unit.Value;
    }
}

internal sealed class UnblockUserHandler(IUserBlockRepository blocks) : ICommandHandler<UnblockUserCommand>
{
    public async Task<Result<Unit>> Handle(UnblockUserCommand cmd, CancellationToken ct)
    {
        if (await blocks.GetAsync(cmd.UserId, cmd.BlockedId, ct) is { } block) blocks.Remove(block);
        return Unit.Value;
    }
}
