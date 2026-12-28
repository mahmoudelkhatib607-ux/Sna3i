using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;

namespace Sna3i.Api.Data;

/// <summary>
/// Migrations EF + données de référence + compte admin (mot de passe haché par Identity).
/// </summary>
public static class DbSeeder
{
    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var sp = scope.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var users = sp.GetRequiredService<UserManager<ApplicationUser>>();
        var roleMgr = sp.GetRequiredService<RoleManager<IdentityRole<Guid>>>();

        // Base créée avant les migrations (EnsureCreated) : on l'enregistre comme déjà au niveau
        // de la migration initiale, puis on applique les suivantes.
        if (await db.Database.CanConnectAsync())
            await db.Database.ExecuteSqlRawAsync(@"
IF OBJECT_ID(N'[AspNetUsers]') IS NOT NULL AND OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] ([MigrationId] nvarchar(150) NOT NULL, [ProductVersion] nvarchar(32) NOT NULL, CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId]));
    INSERT INTO [__EFMigrationsHistory] VALUES (N'20261228135429_Initial', N'8.0.8');
END");
        await db.Database.MigrateAsync();

        foreach (var role in Roles.All)
        {
            if (!await roleMgr.RoleExistsAsync(role))
                await roleMgr.CreateAsync(new IdentityRole<Guid>(role));
        }

        if (!await db.Trades.AnyAsync())
        {
            db.Trades.AddRange(
                new Trade { Name = "Peintre", Slug = "peintre" },
                new Trade { Name = "Ferronnier", Slug = "ferronnier" },
                new Trade { Name = "Staffeur/Plâtrier", Slug = "staffeur-platrier" },
                new Trade { Name = "Menuisier", Slug = "menuisier" },
                new Trade { Name = "Plombier", Slug = "plombier" },
                new Trade { Name = "Carreleur", Slug = "carreleur" },
                new Trade { Name = "Électricien", Slug = "electricien" },
                new Trade { Name = "Maçon", Slug = "maçon" }
            );
            await db.SaveChangesAsync();
        }

        if (!await db.Cities.AnyAsync())
        {
            db.Cities.AddRange(
                new City { Name = "Tunis", Governorate = "Tunis", Latitude = 36.8065, Longitude = 10.1815 },
                new City { Name = "Ariana", Governorate = "Ariana", Latitude = 36.8625, Longitude = 10.1956 },
                new City { Name = "Ben Arous", Governorate = "Ben Arous", Latitude = 36.7531, Longitude = 10.2189 },
                new City { Name = "La Manouba", Governorate = "Manouba", Latitude = 36.8101, Longitude = 10.0956 },
                new City { Name = "La Marsa", Governorate = "Tunis", Latitude = 36.8782, Longitude = 10.3247 },
                new City { Name = "Le Bardo", Governorate = "Tunis", Latitude = 36.8092, Longitude = 10.1406 },
                new City { Name = "Sousse", Governorate = "Sousse", Latitude = 35.8256, Longitude = 10.6084 },
                new City { Name = "Sfax", Governorate = "Sfax", Latitude = 34.7406, Longitude = 10.7603 },
                new City { Name = "Nabeul", Governorate = "Nabeul", Latitude = 36.4561, Longitude = 10.7376 }
            );
            await db.SaveChangesAsync();
        }

        const string adminEmail = "admin@sna3i.tn";
        if (await users.FindByEmailAsync(adminEmail) is null)
        {
            var admin = new ApplicationUser
            {
                UserName = adminEmail,
                Email = adminEmail,
                EmailConfirmed = true,
                FullName = "Administrateur Sna3i",
                CreatedAt = DateTime.UtcNow
            };
            var result = await users.CreateAsync(admin, "Admin#2026");
            if (result.Succeeded)
                await users.AddToRoleAsync(admin, Roles.Admin);
        }
    }
}
