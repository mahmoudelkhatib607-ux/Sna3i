using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

namespace YedPro.Api;

public static class ServiceCollectionExtensions
{
    /// <summary>Authentification par jeton JWT (en-tête Bearer, ou query string pour les hubs SignalR).</summary>
    public static IServiceCollection AddJwtAuthentication(this IServiceCollection services, IConfiguration config)
    {
        var jwt = config.GetSection("Jwt").Get<JwtOptions>()
                  ?? throw new InvalidOperationException("Section 'Jwt' manquante dans appsettings.");

        services.AddAuthentication(o =>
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
                },
                // Compte supprimé ou suspendu, ou mot de passe changé depuis la connexion : le jeton est refusé (401). Le rôle dans l'équipe vient de la
                // base, pas du jeton : un accès donné ou retiré vaut tout de suite.
                OnTokenValidated = async ctx =>
                {
                    var accounts = ctx.HttpContext.RequestServices.GetRequiredService<ActiveAccounts>();
                    if (ctx.Principal?.Identity is not ClaimsIdentity identity || await accounts.FindAsync(ctx.Principal) is not { } account)
                    {
                        ctx.Fail("Compte fermé ou session terminée.");
                        return;
                    }
                    foreach (var claim in identity.FindAll(c => c.Type == identity.RoleClaimType && c.Value is (Roles.Admin or Roles.Moderator)).ToList())
                        identity.RemoveClaim(claim);
                    if (account.StaffRole is { } role) identity.AddClaim(new Claim(identity.RoleClaimType, role));
                }
            };
        });

        return services.AddAuthorization();
    }

    public static IServiceCollection AddSwaggerWithJwt(this IServiceCollection services) =>
        services.AddEndpointsApiExplorer().AddSwaggerGen(c =>
        {
            c.SwaggerDoc("v1", new OpenApiInfo { Title = "YedPro API", Version = "v1" });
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
}
