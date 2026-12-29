namespace YedPro.Application.Users;

/// <summary>
/// Comptes gérés par ASP.NET Identity : mot de passe, rôles, verrouillage, jetons.
/// Identity enregistre chaque opération immédiatement, sans attendre l'unité de travail.
/// </summary>
public interface IAccountService
{
    Task<ApplicationUser?> FindByEmailAsync(string email);
    Task<ApplicationUser?> FindByIdAsync(Guid userId);
    Task<IReadOnlyList<string>> GetRolesAsync(ApplicationUser user);

    /// <summary>Crée le compte et lui donne ses rôles ; en échec, la liste des règles non respectées, en français.</summary>
    Task<Result> CreateAsync(ApplicationUser user, string password, IReadOnlyCollection<string> roles);

    Task<bool> IsLockedOutAsync(ApplicationUser user);
    Task<bool> CheckPasswordAsync(ApplicationUser user, string password);

    /// <summary>Compte un essai raté ; vrai si le compte vient d'être verrouillé.</summary>
    Task<bool> RecordFailedSignInAsync(ApplicationUser user);

    /// <summary>Remet à zéro le compteur d'essais ratés.</summary>
    Task ClearFailedSignInsAsync(ApplicationUser user);

    /// <summary>Lève le verrou du compte.</summary>
    Task UnlockAsync(ApplicationUser user);

    /// <summary>Jeton de réinitialisation du mot de passe, prêt à être placé dans une adresse.</summary>
    Task<string> CreatePasswordResetTokenAsync(ApplicationUser user);

    Task<Result> ResetPasswordAsync(ApplicationUser user, string token, string newPassword);

    /// <summary>Code à 6 chiffres qui prouve que l'utilisateur reçoit les SMS de ce numéro.</summary>
    Task<string> CreatePhoneCodeAsync(ApplicationUser user, TunisianPhone phone);

    /// <summary>Enregistre le numéro comme vérifié ; faux si le code est incorrect ou expiré.</summary>
    Task<bool> ConfirmPhoneAsync(ApplicationUser user, TunisianPhone phone, string code);

    /// <summary>Ce numéro est-il déjà vérifié sur un autre compte ?</summary>
    Task<bool> IsPhoneVerifiedByAnotherAsync(Guid userId, TunisianPhone phone, CancellationToken ct = default);
}

/// <summary>Jeton d'accès (JWT) remis à la connexion.</summary>
public interface IAccessTokenIssuer
{
    (string Token, DateTime ExpiresAt) Create(ApplicationUser user, IReadOnlyCollection<string> roles);
}

/// <summary>Adresses des pages du front, pour les liens envoyés par e-mail.</summary>
public interface IFrontendLinks
{
    string PasswordReset(string email, string token);
}

/// <summary>Utilisateurs connectés en ce moment (temps réel).</summary>
public interface IOnlineUsers
{
    HashSet<Guid> OnlineAmong(IEnumerable<Guid> userIds);
}

/// <summary>Limite d'e-mails « mot de passe oublié » par compte.</summary>
public interface IPasswordResetThrottle
{
    /// <summary>Vrai si l'envoi est permis (il est alors compté).</summary>
    bool TrySend(Guid userId, DateTime nowUtc);
}
