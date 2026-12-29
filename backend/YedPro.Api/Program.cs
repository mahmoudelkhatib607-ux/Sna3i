using Microsoft.EntityFrameworkCore;
using YedPro.Api;
using YedPro.Api.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

// ---------------- Couches (Clean Architecture) ----------------
builder.Services.AddApplication();                          // dispatcher CQRS, pipeline, handlers
builder.Services.AddInfrastructure(builder.Configuration);  // SQL Server, Identity, push, e-mail, SMS, fichiers…

// ---------------- Adaptateurs propres à l'Api ----------------
builder.Services.AddSingleton<IRealtimeNotifier, SignalRRealtimeNotifier>(); // temps réel (SignalR) vu par les couches internes
builder.Services.AddSingleton<CallRegistry>(); // appels audio/vidéo (signalisation WebRTC)
builder.Services.AddSingleton<PresenceTracker>(); // présence en ligne (connexions SignalR)
builder.Services.AddSingleton<IOnlineUsers>(sp => sp.GetRequiredService<PresenceTracker>());
builder.Services.AddHttpContextAccessor();

// ---------------- Sécurité ----------------
builder.Services.AddJwtAuthentication(builder.Configuration);

// ---------------- CORS (front Angular) ----------------
const string CorsPolicy = "frontend";
builder.Services.AddCors(o => o.AddPolicy(CorsPolicy, p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? new[] { "http://localhost:4200" })
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

// ---------------- SignalR + Controllers + Swagger ----------------
builder.Services.AddSignalR();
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

// Servir les photos uploadées depuis wwwroot/uploads
app.UseStaticFiles();

app.UseHttpsRedirection();
app.UseCors(CorsPolicy);
app.UseAuthentication();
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
