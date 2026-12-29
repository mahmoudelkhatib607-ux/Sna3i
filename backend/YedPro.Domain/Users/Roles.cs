namespace YedPro.Domain.Users;

/// <summary>Noms des rôles ASP.NET Identity. Un compte peut cumuler Artisan + Client.</summary>
public static class Roles
{
    public const string Admin = "Admin";
    public const string Artisan = "Artisan";
    public const string Client = "Client";

    public static readonly string[] All = { Admin, Artisan, Client };
}
