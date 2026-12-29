namespace YedPro.Application.Users;

/// <summary>Réponse d'une connexion ou d'une inscription réussie : jeton d'accès et identité.</summary>
internal static class AuthResponseFactory
{
    public static AuthResponseDto Create(ApplicationUser user, IReadOnlyCollection<string> roles, IAccessTokenIssuer tokens)
    {
        var (token, expires) = tokens.Create(user, roles);
        return new AuthResponseDto(token, expires, user.Id, user.FullName, user.Email ?? "", roles.ToArray(), user.AvatarUrl);
    }
}
