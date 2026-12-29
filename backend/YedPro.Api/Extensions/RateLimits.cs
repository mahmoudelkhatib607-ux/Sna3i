using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace YedPro.Api;

/// <summary>
/// Limites contre les requêtes en masse. Par compte quand la personne est connectée ; sinon par adresse IP, avec des
/// seuils larges : en Tunisie, beaucoup de téléphones partagent la même adresse chez leur opérateur.
/// Réglage RateLimits:Enabled (vrai par défaut). Derrière un proxy, activer ASPNETCORE_FORWARDEDHEADERS_ENABLED,
/// sinon tous les visiteurs ont l'adresse du proxy.
/// </summary>
public static class RateLimits
{
    /// <summary>Connexion : 30 essais par minute et par adresse (chaque compte est en plus verrouillé après 8 erreurs).</summary>
    public const string SignIn = "sign-in";
    /// <summary>Inscription et mot de passe oublié : 30 par heure et par adresse.</summary>
    public const string Account = "account";
    /// <summary>Messages : 60 par minute et par compte.</summary>
    public const string Messages = "messages";
    /// <summary>Envoi de fichiers : 40 par minute et par compte.</summary>
    public const string Uploads = "uploads";
    /// <summary>Contenus publiés (publications, commentaires, demandes, devis, avis, signalements, rendez-vous) : 30 par minute et par compte.</summary>
    public const string Content = "content";

    public const string Message = "Trop de tentatives. Patientez un instant puis réessayez.";

    public static IServiceCollection AddRateLimits(this IServiceCollection services, IConfiguration config)
    {
        var enabled = config.GetValue("RateLimits:Enabled", true);
        return services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.OnRejected = async (ctx, ct) =>
            {
                if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
                    ctx.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString();
                ctx.HttpContext.Response.ContentType = "text/plain; charset=utf-8";
                await ctx.HttpContext.Response.WriteAsync(Message, ct);
            };

            // Garde-fou général, bien au-dessus d'un usage normal.
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c =>
                Window(enabled, "all", c, c.User.Identity?.IsAuthenticated == true ? 600 : 1500, TimeSpan.FromMinutes(1)));

            Add(SignIn, 30, TimeSpan.FromMinutes(1));
            Add(Account, 30, TimeSpan.FromHours(1));
            Add(Messages, 60, TimeSpan.FromMinutes(1));
            Add(Uploads, 40, TimeSpan.FromMinutes(1));
            Add(Content, 30, TimeSpan.FromMinutes(1));

            void Add(string policy, int permits, TimeSpan window) =>
                o.AddPolicy(policy, c => Window(enabled, policy, c, permits, window));
        });
    }

    private static RateLimitPartition<string> Window(bool enabled, string policy, HttpContext c, int permits, TimeSpan window)
    {
        if (!enabled) return RateLimitPartition.GetNoLimiter("off");
        var who = c.User.Identity?.IsAuthenticated == true
            ? "u:" + c.User.GetUserId()
            : "ip:" + c.Connection.RemoteIpAddress;
        return RateLimitPartition.GetFixedWindowLimiter($"{policy}|{who}", _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = permits,
            Window = window,
            QueueLimit = 0
        });
    }
}
