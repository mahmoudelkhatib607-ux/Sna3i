using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Sna3i.Api.Data;
using Sna3i.Api.Enums;
using Sna3i.Api.Hubs;
using Sna3i.Api.Models;
using Sna3i.Api.Services;
using Sna3i.Api.Services.Push;

var builder = WebApplication.CreateBuilder(args);

// ---------------- Base de données (SQL Server) ----------------
builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlServer(builder.Configuration.GetConnectionString("Default")));

// ---------------- ASP.NET Identity ----------------
builder.Services
    .AddIdentity<ApplicationUser, IdentityRole<Guid>>(o =>
    {
        o.Password.RequiredLength = 6;
        o.Password.RequireNonAlphanumeric = false;
        o.User.RequireUniqueEmail = true;
        o.Lockout.MaxFailedAccessAttempts = 8;
        o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
    })
    .AddEntityFrameworkStores<AppDbContext>()
    .AddDefaultTokenProviders();
// Liens « mot de passe oublié » valables 2 h.
builder.Services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(2));

// ---------------- JWT ----------------
var jwt = builder.Configuration.GetSection("Jwt").Get<JwtOptions>()
          ?? throw new InvalidOperationException("Section 'Jwt' manquante dans appsettings.");
builder.Services.AddSingleton(jwt);
builder.Services.AddScoped<JwtTokenService>();
builder.Services.AddScoped<NotificationService>();
builder.Services.AddSingleton<FileStorageService>();
builder.Services.AddSingleton<CallRegistry>(); // appels audio/vidéo (signalisation WebRTC)
builder.Services.AddSingleton<PresenceTracker>(); // présence en ligne (connexions SignalR)
builder.Services.AddSingleton(builder.Configuration.GetSection("Email").Get<EmailOptions>() ?? new EmailOptions());
builder.Services.AddSingleton<EmailSender>();
builder.Services.AddSingleton<SmsSender>(); // SMS (dev : App_Data/sms)
builder.Services.AddHostedService<AppointmentReminderService>(); // rappels de rendez-vous
// Notifications push (Web Push + VAPID) : messages, appels, notifications même appli fermée.
builder.Services.AddSingleton<VapidKeyStore>();
builder.Services.AddHttpClient(nameof(WebPushSender), c => c.Timeout = TimeSpan.FromSeconds(15));
builder.Services.AddSingleton<WebPushSender>(sp => new WebPushSender(
    sp.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(WebPushSender)), sp.GetRequiredService<VapidKeyStore>()));
builder.Services.AddSingleton<PushQueue>();
builder.Services.AddHostedService<PushDispatcher>();
builder.Services.AddHttpContextAccessor();

builder.Services.AddAuthentication(o =>
{
    o.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    o.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(o =>
{
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwt.Issuer,
        ValidAudience = jwt.Audience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key))
    };
    // Permettre à SignalR (WebSocket) de lire le jeton depuis la query string.
    o.Events = new JwtBearerEvents
    {
        OnMessageReceived = ctx =>
        {
            var accessToken = ctx.Request.Query["access_token"];
            var path = ctx.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                ctx.Token = accessToken;
            return Task.CompletedTask;
        }
    };
});

builder.Services.AddAuthorization();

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
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Sna3i API", Version = "v1" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        In = ParameterLocation.Header,
        Description = "Saisir : Bearer {token}",
        Name = "Authorization",
        Type = SecuritySchemeType.ApiKey
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } },
            Array.Empty<string>()
        }
    });
});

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

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
app.MapHub<NotificationHub>("/hubs/notifications");

// Applique les migrations + seed au démarrage.
await DbSeeder.SeedAsync(app.Services);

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
