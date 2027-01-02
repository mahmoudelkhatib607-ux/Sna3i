using System.Net;

namespace YedPro.Application.Users.Commands;

/// <summary>Mot de passe oublié : envoie un lien par e-mail. Répond la même chose pour tous, pour ne pas révéler si un compte existe.</summary>
public sealed record RequestPasswordResetCommand(string Email) : ICommand;

/// <summary>Nouveau mot de passe, avec le jeton reçu par e-mail.</summary>
public sealed record ResetPasswordCommand(string Email, string Token, string NewPassword) : ICommand;

internal sealed class RequestPasswordResetHandler(IAccountService accounts, IFrontendLinks links, IEmailSender mail,
    IPasswordResetThrottle throttle, TimeProvider clock)
    : ICommandHandler<RequestPasswordResetCommand>
{
    public async Task<Result<Unit>> Handle(RequestPasswordResetCommand cmd, CancellationToken ct)
    {
        // Même réponse pour tous : elle ne dit rien du compte.
        if (!mail.IsAvailable) return AccountErrors.EmailUnavailable;

        var user = await accounts.FindByEmailAsync(cmd.Email);
        if (user is null || string.IsNullOrEmpty(user.Email)) return Unit.Value;
        // Boîte mail inondée par des demandes répétées : au-delà de la limite, on répond pareil mais rien ne part.
        if (!throttle.TrySend(user.Id, clock.GetUtcNow().UtcDateTime)) return Unit.Value;

        var link = links.PasswordReset(user.Email, await accounts.CreatePasswordResetTokenAsync(user));
        await mail.SendAsync(user.Email, "Réinitialisation de votre mot de passe YedPro", Body(user.FullName, link), "Lien : " + link);
        return Unit.Value;
    }

    private static string Body(string fullName, string link) => $@"<div style=""font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#1c1e21"">
<p>Bonjour {WebUtility.HtmlEncode(fullName)},</p>
<p>Vous avez demandé à réinitialiser votre mot de passe YedPro. Cliquez sur le bouton ci-dessous (lien valable 2 heures) :</p>
<p><a href=""{WebUtility.HtmlEncode(link)}"" style=""display:inline-block;background:#1877f2;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600"">Choisir un nouveau mot de passe</a></p>
<p style=""color:#65676b;font-size:13px"">Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</p>
</div>";
}

internal sealed class ResetPasswordHandler(IAccountService accounts, TimeProvider clock) : ICommandHandler<ResetPasswordCommand>
{
    public async Task<Result<Unit>> Handle(ResetPasswordCommand cmd, CancellationToken ct)
    {
        var user = await accounts.FindByEmailAsync(cmd.Email);
        if (user is null) return AccountErrors.InvalidResetLink;

        var reset = await accounts.ResetPasswordAsync(user, cmd.Token, cmd.NewPassword);
        if (reset.IsFailure) return reset.Error;

        await accounts.ClearFailedSignInsAsync(user);
        if (user.HasTemporaryLockout(clock.GetUtcNow())) await accounts.UnlockAsync(user);
        return Unit.Value;
    }
}
