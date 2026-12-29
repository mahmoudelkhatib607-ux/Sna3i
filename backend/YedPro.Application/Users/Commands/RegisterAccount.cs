using YedPro.Application.Artisans;

namespace YedPro.Application.Users.Commands;

/// <summary>Inscription : compte artisan et/ou client (les autres rôles demandés sont ignorés).</summary>
public sealed record RegisterAccountCommand(string Email, string? Phone, string Password, string FullName, int? CityId,
    IReadOnlyCollection<string> Roles, IReadOnlyCollection<int>? TradeIds) : ICommand<AuthResponseDto>;

internal sealed class RegisterAccountHandler(IAccountService accounts, IArtisanProfileRepository artisans,
    IAccessTokenIssuer tokens, TimeProvider clock) : ICommandHandler<RegisterAccountCommand, AuthResponseDto>
{
    public async Task<Result<AuthResponseDto>> Handle(RegisterAccountCommand cmd, CancellationToken ct)
    {
        // Personne ne peut s'inscrire comme administrateur.
        var roles = cmd.Roles.Where(r => r is Roles.Artisan or Roles.Client).Distinct().ToArray();
        if (roles.Length == 0) return AccountErrors.RoleRequired;
        if (await accounts.FindByEmailAsync(cmd.Email) is not null) return AccountErrors.EmailTaken;

        var user = ApplicationUser.Register(cmd.Email, cmd.Phone, cmd.FullName, cmd.CityId, clock.GetUtcNow().UtcDateTime);
        var created = await accounts.CreateAsync(user, cmd.Password, roles);
        if (created.IsFailure) return created.Error;

        if (roles.Contains(Roles.Artisan)) artisans.Add(ArtisanProfile.OpenFor(user.Id, cmd.TradeIds));

        return AuthResponseFactory.Create(user, await accounts.GetRolesAsync(user), tokens);
    }
}
