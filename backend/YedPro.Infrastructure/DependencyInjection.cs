using System.Reflection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection.Extensions;
using YedPro.Infrastructure.Background;

namespace YedPro.Infrastructure;

public static class DependencyInjection
{
    /// <summary>
    /// Adaptateurs techniques : SQL Server (EF Core), Identity, JWT, notifications, push, e-mail, SMS, fichiers,
    /// tâches de fond ; plus les handlers de lecture et les implémentations des ports de la couche Application.
    /// </summary>
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        // ---------- Base de données et unité de travail ----------
        services.AddDbContext<AppDbContext>(o => o.UseSqlServer(config.GetConnectionString("Default")));
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddSingleton(TimeProvider.System);

        // ---------- Identity ----------
        services
            .AddIdentity<ApplicationUser, IdentityRole<Guid>>(o =>
            {
                o.Password.RequiredLength = 8;
                o.Password.RequiredUniqueChars = 4;
                o.Password.RequireNonAlphanumeric = false;
                o.User.RequireUniqueEmail = true;
                o.Lockout.MaxFailedAccessAttempts = 8;
                o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
            })
            .AddEntityFrameworkStores<AppDbContext>()
            .AddPasswordValidator<CommonPasswords>()
            .AddDefaultTokenProviders();
        // Liens « mot de passe oublié » valables 2 h.
        services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(2));

        services.AddSingleton(config.GetSection("Jwt").Get<JwtOptions>()
                              ?? throw new InvalidOperationException("Section 'Jwt' manquante dans appsettings."));
        services.AddScoped<IAccessTokenIssuer, JwtTokenService>();
        services.AddMemoryCache();
        services.AddSingleton<ActiveAccounts>(); // comptes supprimés ou suspendus : leurs jetons ne valent plus rien
        services.AddSingleton<LiveConnections>(); // temps réel : coupé à la suspension et au changement de mot de passe
        services.AddSingleton<IPasswordResetThrottle, PasswordResetThrottle>(); // limite en mémoire (instance unique)

        // ---------- Notifications, fichiers, e-mail, SMS ----------
        services.AddScoped<NotificationService>();
        services.AddScoped<INotificationService>(sp => sp.GetRequiredService<NotificationService>());
        services.AddSingleton<FileStorageService>();
        services.AddSingleton<IUploadedMedia>(sp => sp.GetRequiredService<FileStorageService>());
        services.AddSingleton(config.GetSection("Email").Get<EmailOptions>() ?? new EmailOptions());
        services.AddSingleton<IEmailSender, EmailSender>();
        services.AddSingleton<ISmsSender, SmsSender>(); // SMS (dev : App_Data/sms)
        services.AddSingleton<IPhoneCodeThrottle, PhoneCodeThrottle>(); // limites en mémoire (instance unique)
        services.AddHostedService<AppointmentReminderService>(); // rappels de rendez-vous

        // ---------- Notifications push (Web Push + VAPID) : messages, appels, notifications appli fermée ----------
        services.AddSingleton<VapidKeyStore>();
        services.AddHttpClient(nameof(WebPushSender), c => c.Timeout = TimeSpan.FromSeconds(15));
        services.AddSingleton<WebPushSender>(sp => new WebPushSender(
            sp.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(WebPushSender)), sp.GetRequiredService<VapidKeyStore>()));
        services.AddSingleton<PushQueue>();
        services.AddHostedService<PushDispatcher>();

        // ---------- Lecture (requêtes CQRS) et ports de la couche Application ----------
        var assembly = typeof(DependencyInjection).Assembly;
        services.AddHandlersFromAssembly(assembly);
        services.AddPortImplementations(assembly);
        return services;
    }

    /// <summary>
    /// Convention : toute classe de cette couche qui implémente un port déclaré dans YedPro.Application
    /// (dépôt, service de lecture…) est enregistrée pour la requête HTTP, sauf si le port l'est déjà.
    /// </summary>
    private static void AddPortImplementations(this IServiceCollection services, Assembly assembly)
    {
        var applicationAssembly = typeof(IUnitOfWork).Assembly;
        foreach (var type in assembly.GetTypes().Where(t => t is { IsClass: true, IsAbstract: false, IsGenericTypeDefinition: false }))
        {
            foreach (var port in type.GetInterfaces().Where(i => i.Assembly == applicationAssembly && !i.IsGenericType))
                services.TryAddScoped(port, type);
        }
    }
}
