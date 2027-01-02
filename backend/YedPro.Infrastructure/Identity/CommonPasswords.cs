using Microsoft.AspNetCore.Identity;

namespace YedPro.Infrastructure.Identity;

/// <summary>
/// Refuse les mots de passe essayés en premier par les voleurs : un mot très courant suivi de quelques chiffres ou signes
/// (« Azerty123! », « Tunisie2026 »), ou l'adresse e-mail elle-même.
/// </summary>
public sealed class CommonPasswords : IPasswordValidator<ApplicationUser>
{
    public const string Code = "PasswordTooCommon";

    private static readonly HashSet<string> Words = new(StringComparer.Ordinal)
    {
        "password", "passwd", "motdepasse", "azerty", "azertyuiop", "qwerty", "qwertyuiop", "bonjour", "salut", "marhaba", "iloveyou",
        "jetaime", "soleil", "doudou", "chouchou", "welcome", "football", "tunisie", "tunisia", "tunis", "tounes", "yedpro", "artisan",
        "client", "abcd", "abcdef", "abcdefg", "abcdefgh", "princesse", "dragon", "monkey", "superman", "secret", "esperance"
    };

    public Task<IdentityResult> ValidateAsync(UserManager<ApplicationUser> manager, ApplicationUser user, string? password) =>
        Task.FromResult(IsCommon(password ?? "", user.Email)
            ? IdentityResult.Failed(new IdentityError { Code = Code, Description = Code })
            : IdentityResult.Success);

    public static bool IsCommon(string password, string? email)
    {
        // Écritures habituelles des lettres : « P@ssw0rd » se lit « password ».
        var text = password.ToLowerInvariant().Replace('@', 'a').Replace('0', 'o').Replace('$', 's').Replace('3', 'e');
        var word = new string(text.Where(char.IsLetter).ToArray());
        var plain = new string(password.ToLowerInvariant().Where(char.IsLetter).ToArray());
        var account = email?.Split('@')[0].ToLowerInvariant();
        return Words.Contains(word) || Words.Contains(plain)
               || (account is { Length: >= 6 } && password.Contains(account, StringComparison.OrdinalIgnoreCase));
    }
}
