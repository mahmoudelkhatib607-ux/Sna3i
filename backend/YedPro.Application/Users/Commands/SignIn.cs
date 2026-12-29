namespace YedPro.Application.Users.Commands;

/// <summary>Connexion par e-mail et mot de passe ; plusieurs essais ratés verrouillent le compte quelques minutes.</summary>
public sealed record SignInCommand(string Email, string Password) : ICommand<AuthResponseDto>;

internal sealed class SignInHandler(IAccountService accounts, IAccessTokenIssuer tokens, TimeProvider clock)
    : ICommandHandler<SignInCommand, AuthResponseDto>
{
    public async Task<Result<AuthResponseDto>> Handle(SignInCommand cmd, CancellationToken ct)
    {
        var user = await accounts.FindByEmailAsync(cmd.Email);
        if (user is null) return AccountErrors.InvalidCredentials;
        if (await accounts.IsLockedOutAsync(user)) return user.LockoutError(clock.GetUtcNow());

        if (!await accounts.CheckPasswordAsync(user, cmd.Password))
            return await accounts.RecordFailedSignInAsync(user)
                ? user.LockoutError(clock.GetUtcNow())
                : AccountErrors.InvalidCredentials;

        await accounts.ClearFailedSignInsAsync(user);
        return AuthResponseFactory.Create(user, await accounts.GetRolesAsync(user), tokens);
    }
}
