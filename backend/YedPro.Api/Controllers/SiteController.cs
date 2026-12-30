using System.Text;
using System.Xml.Linq;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using YedPro.Api.Site;
using YedPro.Application.PublicPages;

namespace YedPro.Api.Controllers;

/// <summary>
/// Pages publiques du site, complétées par le serveur (aperçu des liens partagés, moteurs de recherche).
/// En ligne, le serveur web envoie ici les adresses /artisans/…, /publications/…, /marketplace/{id}, /metiers/…, /sitemap.xml et /robots.txt (voir README).
/// </summary>
[ApiController]
[Route("site")]
[ApiExplorerSettings(IgnoreApi = true)]
public class SiteController(FrontPage site, IMemoryCache cache) : ApiControllerBase
{
    [HttpGet("artisans/{id}")]
    public Task<IActionResult> Artisan(string id, CancellationToken ct) => Guid.TryParse(id, out var artisanId)
        ? Page(new PublicArtisanQuery(artisanId), a => PublicPages.Artisan(a, site), ct)
        : Missing(ct);

    [HttpGet("publications/{id}")]
    public Task<IActionResult> Post(string id, CancellationToken ct) => Guid.TryParse(id, out var postId)
        ? Page(new PublicPostQuery(postId), PublicPages.Post, ct)
        : Missing(ct);

    [HttpGet("marketplace/{id}")]
    public Task<IActionResult> Listing(string id, CancellationToken ct) => Guid.TryParse(id, out var listingId)
        ? Page(new PublicListingQuery(listingId), PublicPages.Listing, ct)
        : Missing(ct);

    [HttpGet("metiers/{trade}")]
    [HttpGet("metiers/{trade}/{governorate}")]
    public Task<IActionResult> Trade(string trade, string? governorate, CancellationToken ct) =>
        Page(new PublicTradeQuery(trade, governorate), t => PublicPages.Trade(t, site), ct);

    [HttpGet("sitemap.xml")]
    public async Task<IActionResult> Sitemap(CancellationToken ct)
    {
        if (!cache.TryGetValue("sitemap", out string? xml) || xml is null)
        {
            var entries = (await Dispatcher.Send(new SitemapQuery(), ct)).Value;
            XNamespace ns = "http://www.sitemaps.org/schemas/sitemap/0.9";
            xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" + new XElement(ns + "urlset", entries.Select(e =>
                new XElement(ns + "url",
                    new XElement(ns + "loc", site.Absolute(e.Path)),
                    e.LastModified is { } date ? new XElement(ns + "lastmod", date.ToString("yyyy-MM-dd")) : null)));
            cache.Set("sitemap", xml, TimeSpan.FromHours(1));
        }
        return Content(xml, "application/xml", Encoding.UTF8);
    }

    [HttpGet("robots.txt")]
    public IActionResult Robots() => Content(
        "User-agent: *\n" + string.Concat(PrivatePaths.Select(p => $"Disallow: {p}\n")) + $"\nSitemap: {site.SiteUrl}/sitemap.xml\n",
        "text/plain", Encoding.UTF8);

    private static readonly string[] PrivatePaths =
        ["/admin", "/agenda", "/demandes", "/enregistrements", "/messages", "/notifications", "/parametres", "/profile",
         "/reinitialiser-mot-de-passe", "/tableau-de-bord", "/verification"];

    private async Task<IActionResult> Page<T>(IRequest<T> query, Func<T, PageContent> page, CancellationToken ct)
    {
        var result = await Dispatcher.Send(query, ct);
        return result.IsSuccess ? await Html(page(result.Value), StatusCodes.Status200OK, ct) : await Missing(ct);
    }

    /// <summary>404 pour les moteurs de recherche ; l'application démarre quand même et l'explique au visiteur.</summary>
    private Task<IActionResult> Missing(CancellationToken ct) =>
        Html(PublicPages.Missing(Request.Path.Value!["/site".Length..]), StatusCodes.Status404NotFound, ct);

    private async Task<IActionResult> Html(PageContent page, int status, CancellationToken ct)
    {
        Response.Headers[FrontPage.Header] = "1";
        Response.Headers.CacheControl = "no-cache";
        return new ContentResult { Content = await site.RenderAsync(page, ct), ContentType = "text/html; charset=utf-8", StatusCode = status };
    }
}
