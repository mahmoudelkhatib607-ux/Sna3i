using System.Text.RegularExpressions;
using Microsoft.Net.Http.Headers;

namespace YedPro.Api.Site;

/// <summary>
/// Site et API sur un seul hébergement (réglage App:SingleHost). Plusieurs adresses existent des deux côtés
/// (/artisans/…, /notifications) : l'API répond donc sous /api, et tout le reste est le site, copié dans wwwroot.
/// À placer avant les fichiers statiques et le routage.
/// </summary>
public static partial class SingleHost
{
    private const string Index = "/index.html";

    public static WebApplication UseSingleHost(this WebApplication app)
    {
        if (!app.Configuration.GetValue("App:SingleHost", false)) return app;
        var files = app.Environment.WebRootFileProvider;

        app.Use((ctx, next) =>
        {
            var request = ctx.Request;
            if (request.Path.StartsWithSegments("/api", out var matched, out var rest))
            {
                request.PathBase = request.PathBase.Add(matched);
                request.Path = rest;
                return next();
            }
            if (request.Path.StartsWithSegments("/uploads")) return next();
            if (!HttpMethods.IsGet(request.Method) && !HttpMethods.IsHead(request.Method)) return NotFound(ctx);

            var path = request.Path.Value ?? "/";
            if (IsPublicPage(path)) request.Path = "/site" + path;
            else if (path == "/" || !files.GetFileInfo(path).Exists)
            {
                // Un fichier absent reste une erreur : la page d'accueil à la place d'un script casserait l'application.
                if (Path.HasExtension(path)) return NotFound(ctx);
                request.Path = Index;
            }
            ctx.Response.OnStarting(() =>
            {
                // Scripts et styles : leur nom change avec leur contenu, le navigateur les garde. Le reste est revérifié
                // à chaque visite, pour qu'une mise à jour se voie tout de suite.
                if (!ctx.Response.Headers.ContainsKey(HeaderNames.CacheControl))
                    ctx.Response.Headers.CacheControl = ctx.Response.StatusCode == StatusCodes.Status200OK && Hashed().IsMatch(path)
                        ? "public, max-age=31536000, immutable" : "no-cache";
                return Task.CompletedTask;
            });
            return next();
        });
        return app;
    }

    [GeneratedRegex(@"-[A-Z0-9]{8}\.(js|css)$")]
    private static partial Regex Hashed();

    private static bool IsPublicPage(string path) =>
        path is "/sitemap.xml" or "/robots.txt"
        || path.StartsWith("/artisans/", StringComparison.OrdinalIgnoreCase)
        || path.StartsWith("/publications/", StringComparison.OrdinalIgnoreCase)
        // « /marketplace/vendre » et les autres écrans de la marketplace restent à l'application.
        || (path.StartsWith("/marketplace/", StringComparison.OrdinalIgnoreCase) && Guid.TryParse(path["/marketplace/".Length..], out _))
        || path.StartsWith("/metiers/", StringComparison.OrdinalIgnoreCase);

    private static Task NotFound(HttpContext ctx)
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return Task.CompletedTask;
    }
}
