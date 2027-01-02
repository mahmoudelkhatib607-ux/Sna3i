namespace YedPro.Domain.Users;

/// <summary>Règles des comptes non respectées (messages renvoyés au client et traduits côté Angular).</summary>
public static class AccountErrors
{
    public static readonly Error NotFound = Error.NotFound();
    public static readonly Error RoleRequired = Error.Validation("Au moins un rôle valide (Artisan ou Client) est requis.");
    public static readonly Error EmailTaken = Error.Conflict("Un compte existe déjà avec cet email.");
    public static readonly Error InvalidCredentials = Error.Unauthorized("Email ou mot de passe incorrect.");
    public static readonly Error Suspended = Error.Forbidden("Ce compte a été suspendu. Contactez le support YedPro.");
    /// <summary>Suspension limitée : la personne sait quand elle pourra revenir.</summary>
    public static Error SuspendedUntil(DateTimeOffset end) => Error.Forbidden(
        $"Ce compte est suspendu jusqu'au {TunisTime.ToLocal(end.UtcDateTime).ToString("dd/MM/yyyy HH:mm", TunisTime.Fr)}. Contactez le support YedPro.");
    public static readonly Error UnsupportedLanguage = Error.Validation("Langue non prise en charge.");
    public static readonly Error CannotBlockSelf = Error.Validation("Vous ne pouvez pas vous bloquer vous-même.");

    public const string InvalidResetLinkMessage = "Lien invalide ou expiré. Refaites une demande de réinitialisation.";
    public static readonly Error InvalidResetLink = Error.Validation([InvalidResetLinkMessage]);

    public static readonly Error EmailUnavailable = Error.Validation("L'envoi d'e-mails n'est pas encore disponible. Écrivez-nous depuis la page « Contacter YedPro ».");

    public static Error TooManyAttempts(int minutes) => Error.TooManyRequests(
        $"Trop de tentatives. Réessayez dans {minutes} min ou réinitialisez votre mot de passe.");
}

/// <summary>Règles de la vérification du téléphone par SMS.</summary>
public static class PhoneErrors
{
    public static readonly Error InvalidNumberWithExample = Error.Validation("Numéro invalide. Exemple : 22 123 456.");
    public static readonly Error InvalidNumber = Error.Validation("Numéro invalide.");
    public static readonly Error SmsUnavailable = Error.Validation("L'envoi de SMS n'est pas encore disponible.");
    public static readonly Error AlreadyVerifiedElsewhere = Error.Conflict("Ce numéro est déjà vérifié sur un autre compte.");
    public static readonly Error TooManyCodeAttempts = Error.Validation("Trop d'essais. Demandez un nouveau code.");
    public static readonly Error InvalidCode = Error.Validation("Code incorrect ou expiré.");

    public static Error ResendTooSoon(TimeSpan remaining) => Error.TooManyRequests(
        $"Patientez {Math.Ceiling(remaining.TotalSeconds)} s avant de redemander un code.");
}
