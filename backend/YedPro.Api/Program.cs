using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using YedPro.Api;
using YedPro.Api.Infrastructure;
using YedPro.Api.Site;

var builder = WebApplication.CreateBuilder(args);

// Clé des jetons : jamais dans le dépôt (App_Data en développement, variable d'environnement ailleurs).
builder.Configuration["Jwt:Key"] = SigningKey.Resolve(builder.Configuration, builder.Environment);

// ---------------- Couches (Clean Architecture) ----------------
builder.Services.AddApplication();                          // dispatcher CQRS, pipeline, handlers
builder.Services.AddInfrastructure(builder.Configuration);  // SQL Server, Identity, push, e-mail, SMS, fichiers…

// ---------------- Adaptateurs propres à l'Api ----------------
builder.Services.AddSingleton<IRealtimeNotifier, SignalRRealtimeNotifier>(); // temps réel (SignalR) vu par les couches internes
builder.Services.AddSingleton<CallRegistry>(); // appels audio/vidéo (signalisation WebRTC)
builder.Services.AddSingleton<PresenceTracker>(); // présence en ligne (connexions SignalR)
builder.Services.AddSingleton<IOnlineUsers>(sp => sp.GetRequiredService<PresenceTracker>());
builder.Services.AddHttpContextAccessor();
builder.Services.AddHttpClient(nameof(FrontPage), c => c.Timeout = TimeSpan.FromSeconds(5));
builder.Services.AddSingleton<FrontPage>(); // pages publiques (aperçu des liens, moteurs de recherche)

// ---------------- Sécurité ----------------
builder.Services.AddJwtAuthentication(builder.Configuration);
builder.Services.AddRateLimits(builder.Configuration);

// Clés des liens « mot de passe oublié » : gardées sur disque, sinon un redémarrage chez l'hébergeur annule les liens envoyés.
if (!builder.Environment.IsDevelopment())
    builder.Services.AddDataProtection().SetApplicationName("YedPro")
        .PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(builder.Environment.ContentRootPath, "App_Data", "keys")));

// ---------------- CORS (front Angular) ----------------
const string CorsPolicy = "frontend";
builder.Services.AddCors(o => o.AddPolicy(CorsPolicy, p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? new[] { "http://localhost:4200" })
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

// ---------------- SignalR + Controllers + Swagger ----------------
builder.Services.AddSignalR(o => o.AddFilter<ActiveAccountHubFilter>());
builder.Services.AddControllers();
builder.Services.AddSwaggerWithJwt();

// Limite taille formulaires (upload photos)
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o =>
{
    o.MultipartBodyLengthLimit = 120 * 1024 * 1024; // vidéos : plusieurs fichiers par envoi
});
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 120 * 1024 * 1024);

var app = builder.Build();

// ---------------- Pipeline ----------------
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
}

app.Use((ctx, next) =>
{
    // Un fichier envoyé par un utilisateur n'est jamais interprété comme une page.
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    return next();
});

app.UseSingleHost(); // site et API à la même adresse, si App:SingleHost

// Servir les photos uploadées depuis wwwroot/uploads (et le site, en hébergement unique)
app.UseStaticFiles(new StaticFileOptions
{
    // Un fichier téléversé ne change jamais (nom unique) : le téléphone le garde au lieu de le retélécharger.
    OnPrepareResponse = c =>
    {
        if (c.Context.Request.Path.StartsWithSegments("/uploads"))
            c.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
    }
});
app.UseRouting(); // après UseSingleHost, qui change l'adresse demandée

app.UseHttpsRedirection();
app.UseCors(CorsPolicy);
app.UseAuthentication();
app.UseRateLimiter(); // après l'authentification : la limite suit le compte
app.UseAuthorization();
app.UseMiddleware<DomainExceptionMiddleware>();

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
app.MapHub<NotificationHub>("/hubs/notifications");

// Applique les migrations + seed au démarrage.
await DbSeeder.SeedAsync(app.Services);

// Création ou mise à jour de la base sans démarrer le serveur : dotnet run -- migrate
if (args.Any(a => a.Equals("migrate", StringComparison.OrdinalIgnoreCase)))
    return;

// Génération en masse de comptes de test : dotnet run -- seeddemo [nombre]
if (args.Any(a => a.Equals("seeddemo", StringComparison.OrdinalIgnoreCase)))
{
    // Ces comptes ont tous le même mot de passe, public.
    if (!app.Environment.IsDevelopment())
        throw new InvalidOperationException("Les comptes de démo ne se créent qu'en développement.");
    var idx = Array.FindIndex(args, a => a.Equals("seeddemo", StringComparison.OrdinalIgnoreCase));
    var count = (idx + 1 < args.Length && int.TryParse(args[idx + 1], out var n)) ? n : 10000;
    await DemoSeeder.SeedAsync(app.Services, count);
    return; // on ne démarre pas le serveur web
}

// Met l'activité des comptes démo en accord avec les compteurs affichés (avis et notes,
// réactions et commentaires des publications) : dotnet run -- seedactivity
if (args.Any(a => a.Equals("seedactivity", StringComparison.OrdinalIgnoreCase)))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await DemoSeeder.BackfillReviewsAsync(db);
    await DemoSeeder.BackfillPostActivityAsync(db);
    return;
}

app.Run();
