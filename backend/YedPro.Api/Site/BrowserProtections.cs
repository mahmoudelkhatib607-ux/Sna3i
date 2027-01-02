using Microsoft.AspNetCore.Http.Features;

namespace YedPro.Api.Site;

/// <summary>Règles de sécurité données au navigateur, et taille maximale des envois de texte.</summary>
public static class BrowserProtections
{
    /// <summary>Un envoi de texte (message, annonce, devis…) reste petit ; les photos et vidéos passent par des formulaires.</summary>
    private const long MaxJsonBytes = 256 * 1024;

    /// <summary>
    /// Ce que le site a le droit de charger : ses propres scripts (jamais de code écrit dans la page), ses images, celles de la carte.
    /// Un code malveillant glissé dans un message ne s'exécute pas, et une autre page ne peut pas afficher YedPro dans un cadre.
    /// </summary>
    private const string SitePolicy =
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
        "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org; media-src 'self' data: blob:; " +
        "connect-src 'self' blob: data: {0}; worker-src 'self'; manifest-src 'self'; frame-src 'none'; frame-ancestors 'none'; " +
        "object-src 'none'; base-uri 'self'; form-action 'self'";

    public static WebApplication UseBrowserProtections(this WebApplication app)
    {
        var singleHost = app.Configuration.GetValue("App:SingleHost", false);
        // Certains anciens navigateurs ne comptent pas wss:// dans 'self'.
        var site = app.Configuration["App:FrontendUrl"]?.TrimEnd('/') ?? "";
        var policy = string.Format(SitePolicy, site.Replace("https://", "wss://").Replace("http://", "ws://"));

        app.Use((ctx, next) =>
        {
            var headers = ctx.Response.Headers;
            // Un fichier envoyé par un utilisateur n'est jamais interprété comme une page.
            headers["X-Content-Type-Options"] = "nosniff";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers["X-Frame-Options"] = "DENY";
            headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()";
            if (singleHost) headers["Content-Security-Policy"] = policy;

            if (ctx.Request.ContentType?.Contains("json", StringComparison.OrdinalIgnoreCase) == true)
            {
                if (ctx.Request.ContentLength > MaxJsonBytes)
                {
                    ctx.Response.StatusCode = StatusCodes.Status413PayloadTooLarge;
                    return Task.CompletedTask;
                }
                // Taille non annoncée : la lecture s'arrête à la limite.
                if (ctx.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = MaxJsonBytes;
            }
            return next();
        });
        return app;
    }
}
