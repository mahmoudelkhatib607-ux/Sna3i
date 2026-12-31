namespace YedPro.Domain.Users;

/// <summary>Noms des rôles ASP.NET Identity. Un compte peut cumuler Artisan + Client.</summary>
public static class Roles
{
    public const string Admin = "Admin";
    /// <summary>Traite les signalements, les badges et l'aide, sans toucher aux comptes ni aux réglages.</summary>
    public const string Moderator = "Moderator";
    /// <summary>Tous ceux qui entrent dans l'administration (attribut Authorize).</summary>
    public const string Staff = Admin + "," + Moderator;
    public const string Artisan = "Artisan";
    public const string Client = "Client";

    public static readonly string[] All = { Admin, Moderator, Artisan, Client };
}
