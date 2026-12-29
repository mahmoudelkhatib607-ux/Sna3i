using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Catalog;

namespace YedPro.Infrastructure.Persistence.Seed;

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

        await SeedPlacesAsync(db);
        await RepairDemoVideosAsync(db, sp.GetRequiredService<IConfiguration>());
        await IndexExistingHashtagsAsync(db);

        await SeedAdministratorAsync(sp, users);
    }

    /// <summary>Compte administrateur de développement (indiqué dans le README, donc public).</summary>
    public const string DevAdminEmail = "admin@yedpro.tn";
    public const string DevAdminPassword = "Admin#2026";

    /// <summary>
    /// En développement : compte connu de tous. Ailleurs : compte des réglages Admin:Email et Admin:Password, et refus
    /// de démarrer si le mot de passe public ouvre encore un compte administrateur.
    /// </summary>
    private static async Task SeedAdministratorAsync(IServiceProvider sp, UserManager<ApplicationUser> users)
    {
        var development = sp.GetRequiredService<IHostEnvironment>().IsDevelopment();
        var config = sp.GetRequiredService<IConfiguration>();
        var adminEmail = config["Admin:Email"];
        var adminPassword = config["Admin:Password"];
        if (string.IsNullOrWhiteSpace(adminEmail)) adminEmail = DevAdminEmail;
        if (string.IsNullOrWhiteSpace(adminPassword) && development) adminPassword = DevAdminPassword;

        if (!development)
        {
            if (adminPassword == DevAdminPassword)
                throw new InvalidOperationException("Admin:Password est le mot de passe public de développement. Choisissez-en un autre.");
            foreach (var existing in await users.GetUsersInRoleAsync(Roles.Admin))
                if (await users.CheckPasswordAsync(existing, DevAdminPassword))
                    throw new InvalidOperationException($"Le compte administrateur {existing.Email} a encore le mot de passe public de développement. Changez-le avant de démarrer.");
        }

        if (await users.FindByEmailAsync(adminEmail) is null)
        {
            if (string.IsNullOrWhiteSpace(adminPassword))
            {
                sp.GetRequiredService<ILoggerFactory>().CreateLogger(nameof(DbSeeder))
                    .LogWarning("Aucun administrateur créé : définissez Admin__Email et Admin__Password, puis redémarrez.");
                return;
            }

            var admin = new ApplicationUser
            {
                UserName = adminEmail,
                Email = adminEmail,
                EmailConfirmed = true,
                FullName = "Administrateur YedPro",
                CreatedAt = DateTime.UtcNow
            };
            var result = await users.CreateAsync(admin, adminPassword);
            if (!result.Succeeded)
                throw new InvalidOperationException("Compte administrateur refusé : " + string.Join(" ", result.Errors.Select(e => e.Description)));
            await users.AddToRoleAsync(admin, Roles.Admin);
        }
    }

    /// <summary>Les anciennes vidéos de démo étaient chez Google, qui les a retirées : leurs publications montrent celles du front.</summary>
    private static async Task RepairDemoVideosAsync(AppDbContext db, IConfiguration config)
    {
        const string bucket = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/";
        string[][] gone = [[bucket + "BigBuckBunny.mp4", bucket + "ElephantsDream.mp4"], [bucket + "ForBiggerBlazes.mp4", bucket + "ForBiggerJoyrides.mp4"]];
        var videos = DemoSeeder.SampleVideos(config);
        for (var i = 0; i < gone.Length; i++)
        {
            var (old, url) = (gone[i], videos[i]);
            await db.PostPhotos.Where(p => old.Contains(p.Url)).ExecuteUpdateAsync(s => s.SetProperty(p => p.Url, url));
        }
    }

    /// <summary>Publications d'avant les hashtags : relevées une fois (rien à faire dès qu'il y en a un en base).</summary>
    private static async Task IndexExistingHashtagsAsync(AppDbContext db)
    {
        if (await db.PostHashtags.AnyAsync()) return;
        var posts = await db.Posts.Where(p => p.Description.Contains("#")).ToListAsync();
        foreach (var post in posts) post.IndexHashtags();
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
    }

    /// <summary>
    /// Ajoute les délégations qui manquent (gouvernorat et nom). Les villes déjà en base gardent leur identifiant :
    /// les comptes, publications et demandes existants ne changent pas.
    /// </summary>
    private static async Task SeedPlacesAsync(AppDbContext db)
    {
        var known = (await db.Cities.Select(c => new { c.Governorate, c.Name }).ToListAsync())
            .Select(c => (c.Governorate, c.Name)).ToHashSet();
        var missing = TunisianPlaces.Places.Where(p => !known.Contains((p.Governorate, p.Name)))
            .Select(p => new City { Name = p.Name, Governorate = p.Governorate, Latitude = p.Lat, Longitude = p.Lng }).ToList();
        if (missing.Count == 0) return;
        db.Cities.AddRange(missing);
        await db.SaveChangesAsync();
    }
}
