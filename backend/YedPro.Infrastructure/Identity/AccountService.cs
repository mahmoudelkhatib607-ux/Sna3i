using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Identity;

/// <summary>Comptes gérés par ASP.NET Identity ; les messages d'Identity sont traduits en français.</summary>
internal sealed class AccountService(UserManager<ApplicationUser> users, AppDbContext db, ActiveAccounts active, LiveConnections connections) : IAccountService
{
    public Task<ApplicationUser?> FindByEmailAsync(string email) => users.FindByEmailAsync(email);

    public Task<ApplicationUser?> FindByIdAsync(Guid userId) => users.FindByIdAsync(userId.ToString());

    public async Task<IReadOnlyList<string>> GetRolesAsync(ApplicationUser user) => (await users.GetRolesAsync(user)).ToArray();

    public async Task<Result> CreateAsync(ApplicationUser user, string password, IReadOnlyCollection<string> roles)
    {
        var created = await users.CreateAsync(user, password);
        if (!created.Succeeded) return Error.Validation(created.Errors.Select(Fr).ToArray());
        await users.AddToRolesAsync(user, roles);
        return Result.Success();
    }

    public Task<bool> IsLockedOutAsync(ApplicationUser user) => users.IsLockedOutAsync(user);

    public Task<bool> CheckPasswordAsync(ApplicationUser user, string password) => users.CheckPasswordAsync(user, password);

    public async Task<bool> RecordFailedSignInAsync(ApplicationUser user)
    {
        if (!await users.GetLockoutEnabledAsync(user)) return false;
        await users.AccessFailedAsync(user);
        return await users.IsLockedOutAsync(user);
    }

    public async Task ClearFailedSignInsAsync(ApplicationUser user)
    {
        if (await users.GetAccessFailedCountAsync(user) > 0) await users.ResetAccessFailedCountAsync(user);
    }

    public Task UnlockAsync(ApplicationUser user) => users.SetLockoutEndDateAsync(user, null);

    public async Task<string> CreatePasswordResetTokenAsync(ApplicationUser user) =>
        WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(await users.GeneratePasswordResetTokenAsync(user)));

    public async Task<Result> ResetPasswordAsync(ApplicationUser user, string token, string newPassword)
    {
        string decoded;
        try { decoded = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(token)); }
        catch (FormatException) { return AccountErrors.InvalidResetLink; }

        var reset = await users.ResetPasswordAsync(user, decoded, newPassword);
        if (!reset.Succeeded)
            return Error.Validation(reset.Errors
                .Select(e => e.Code == "InvalidToken" ? AccountErrors.InvalidResetLinkMessage : Fr(e)).ToArray());

        await SignOutEverywhereAsync(user.Id);
        return Result.Success();
    }

    /// <summary>
    /// Nouveau mot de passe : tous les appareils sont déconnectés, y compris celui d'un voleur. Les anciens jetons ne passent
    /// plus, le temps réel est coupé et les notifications ne partent plus (le téléphone se réabonne à la reconnexion).
    /// </summary>
    private async Task SignOutEverywhereAsync(Guid userId)
    {
        active.Forget(userId);
        connections.Close(userId);
        await db.WebPushSubscriptions.Where(s => s.UserId == userId).ExecuteDeleteAsync();
    }

    public Task<string> CreatePhoneCodeAsync(ApplicationUser user, TunisianPhone phone) =>
        users.GenerateChangePhoneNumberTokenAsync(user, phone.Value);

    public async Task<bool> ConfirmPhoneAsync(ApplicationUser user, TunisianPhone phone, string code) =>
        (await users.ChangePhoneNumberAsync(user, phone.Value, code)).Succeeded;

    public Task<bool> IsPhoneVerifiedByAnotherAsync(Guid userId, TunisianPhone phone, CancellationToken ct = default) =>
        db.Users.AnyAsync(u => u.Id != userId && u.PhoneNumber == phone.Value && u.PhoneNumberConfirmed, ct);

    /// <summary>Messages Identity en français (les plus courants).</summary>
    private static string Fr(IdentityError e) => e.Code switch
    {
        "PasswordTooShort" => "Le mot de passe doit contenir au moins 8 caractères.",
        "PasswordRequiresUniqueChars" or CommonPasswords.Code => "Ce mot de passe est trop facile à deviner.",
        "PasswordRequiresDigit" => "Le mot de passe doit contenir au moins un chiffre.",
        "PasswordRequiresLower" => "Le mot de passe doit contenir au moins une minuscule.",
        "PasswordRequiresUpper" => "Le mot de passe doit contenir au moins une majuscule.",
        "PasswordRequiresNonAlphanumeric" => "Le mot de passe doit contenir au moins un caractère spécial.",
        "DuplicateEmail" or "DuplicateUserName" => "Un compte existe déjà avec cet e-mail.",
        "InvalidEmail" => "Adresse e-mail invalide.",
        _ => e.Description
    };
}

/// <summary>Adresses du front (réglage App:FrontendUrl).</summary>
internal sealed class FrontendLinks(IConfiguration config) : IFrontendLinks
{
    public string PasswordReset(string email, string token)
    {
        var front = (config["App:FrontendUrl"] ?? "http://localhost:4200").TrimEnd('/');
        return $"{front}/reinitialiser-mot-de-passe?email={Uri.EscapeDataString(email)}&token={token}";
    }
}
