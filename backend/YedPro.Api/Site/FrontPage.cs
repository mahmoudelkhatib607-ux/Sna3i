using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;

namespace YedPro.Api.Site;

/// <summary>Ce que le serveur ajoute à la page de l'application : balises d'aperçu, données structurées, contenu lisible.</summary>
/// <param name="Path">Chemin de la page (adresse officielle).</param>
/// <param name="ImageUrl">Image d'aperçu ; sans elle, celle de YedPro.</param>
/// <param name="Html">Contenu déjà échappé, affiché jusqu'au démarrage d'Angular.</param>
public sealed record PageContent(string Path, string Title, string Description, string? ImageUrl, string Html,
    object? StructuredData = null, string Type = "website", bool Index = true);

/// <summary>
/// La page index.html du front, complétée par le serveur. Les visiteurs et les robots reçoivent la même page, à la même
/// adresse : Angular démarre dessus normalement. Le modèle vient du fichier App:FrontendIndex, sinon de App:FrontendUrl.
/// </summary>
public sealed partial class FrontPage(IConfiguration config, IHttpClientFactory http, IMemoryCache cache, ILogger<FrontPage> log)
{
    /// <summary>Présent sur ces pages : le service worker ne garde pas leur contenu comme page de démarrage hors connexion.</summary>
    public const string Header = "X-YedPro-Page";

    private const string Fallback =
        "<!doctype html><html lang=\"fr\"><head><meta charset=\"utf-8\" /><title>YedPro</title>" +
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" /></head><body><app-root></app-root></body></html>";

    public string SiteUrl { get; } = (config["App:FrontendUrl"] ?? "http://localhost:4200").TrimEnd('/');

    public async Task<string> RenderAsync(PageContent page, CancellationToken ct)
    {
        var html = await TemplateAsync(ct);
        html = TitleTag().Replace(html, "");
        html = DescriptionTag().Replace(html, "");
        html = ReplaceFirst(html, "</head>", Head(page) + "</head>");
        return ReplaceFirst(html, "<app-root></app-root>",
            $"<app-root><main style=\"max-width:680px;margin:24px auto;padding:0 16px;font-family:system-ui,sans-serif;line-height:1.5\">{page.Html}</main></app-root>");
    }

    public string Absolute(string pathOrUrl) =>
        Uri.TryCreate(pathOrUrl, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https" && !pathOrUrl.StartsWith('/')
            ? pathOrUrl
            : SiteUrl + "/" + pathOrUrl.TrimStart('/');

    private string Head(PageContent page)
    {
        var url = Absolute(page.Path);
        var head = new StringBuilder();
        head.Append($"<title>{E(page.Title)}</title>\n");
        Meta("name", "description", page.Description);
        if (!page.Index) Meta("name", "robots", "noindex");
        else head.Append($"  <link rel=\"canonical\" href=\"{E(url)}\" />\n");
        Meta("property", "og:site_name", "YedPro");
        Meta("property", "og:type", page.Type);
        Meta("property", "og:title", page.Title);
        Meta("property", "og:description", page.Description);
        Meta("property", "og:url", url);
        Meta("property", "og:image", Absolute(page.ImageUrl ?? "/icons/share.png"));
        Meta("name", "twitter:card", page.ImageUrl is null ? "summary" : "summary_large_image");
        // L'encodeur par défaut échappe « < », « > » et « & » : le texte des utilisateurs ne peut pas fermer la balise.
        if (page.StructuredData is { } data)
            head.Append($"  <script type=\"application/ld+json\">{JsonSerializer.Serialize(data)}</script>\n");
        return head.ToString();

        void Meta(string attribute, string name, string content) =>
            head.Append($"  <meta {attribute}=\"{name}\" content=\"{E(content)}\" />\n");
    }

    private async Task<string> TemplateAsync(CancellationToken ct)
    {
        if (cache.TryGetValue(nameof(FrontPage), out string? cached) && cached is not null) return cached;
        try
        {
            var file = config["App:FrontendIndex"];
            var html = string.IsNullOrWhiteSpace(file)
                ? await http.CreateClient(nameof(FrontPage)).GetStringAsync(SiteUrl + "/index.html", ct)
                : await File.ReadAllTextAsync(file, ct);
            // Court : après une mise en ligne, l'ancienne page désignerait des fichiers qui n'existent plus.
            return cache.Set(nameof(FrontPage), html, TimeSpan.FromSeconds(30));
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or UnauthorizedAccessException
                                   || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            // L'aperçu reste utile sans l'application.
            log.LogWarning(ex, "Page du front introuvable (App:FrontendIndex ou App:FrontendUrl)");
            return Fallback;
        }
    }

    public static string E(string? text) => WebUtility.HtmlEncode(text ?? "");

    private static string ReplaceFirst(string text, string old, string replacement)
    {
        var at = text.IndexOf(old, StringComparison.OrdinalIgnoreCase);
        return at < 0 ? text : string.Concat(text.AsSpan(0, at), replacement, text.AsSpan(at + old.Length));
    }

    [GeneratedRegex(@"<title>.*?</title>\s*", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex TitleTag();
    [GeneratedRegex(@"<meta\s+name=""description""[^>]*>\s*", RegexOptions.IgnoreCase)]
    private static partial Regex DescriptionTag();
}
