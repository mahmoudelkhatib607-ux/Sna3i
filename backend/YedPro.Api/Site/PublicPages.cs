using System.Globalization;
using System.Text;
using YedPro.Application.PublicPages;
using static YedPro.Api.Site.FrontPage;

namespace YedPro.Api.Site;

/// <summary>Textes des pages publiques (en français : langue par défaut du site).</summary>
public static class PublicPages
{
    private static readonly CultureInfo Fr = CultureInfo.GetCultureInfo("fr-FR");

    public static PageContent Artisan(PublicArtisan a, FrontPage site)
    {
        var trades = a.Trades.Length > 0 ? string.Join(", ", a.Trades) : "Artisan";
        var job = trades + (a.City is null ? "" : " " + At(a.City));
        var facts = new List<string> { job };
        if (a.ReviewsCount > 0) facts.Add($"{Rating(a.Rating)}/5 ({a.ReviewsCount} avis)");
        if (a.IsVerified) facts.Add("artisan vérifié");
        var description = Short(string.Join(" · ", facts) + (string.IsNullOrWhiteSpace(a.Bio) ? "" : ". " + a.Bio));

        var html = new StringBuilder($"<h1>{E(a.Name)}</h1><p>{E(string.Join(" · ", facts))}</p>");
        if (!string.IsNullOrWhiteSpace(a.Bio)) html.Append($"<p>{E(a.Bio)}</p>");
        if (a.Reviews.Count > 0)
            html.Append("<h2>Derniers avis</h2><ul>")
                .AppendJoin("", a.Reviews.Select(r => $"<li>{r.Rating}/5 : {E(r.Comment)}</li>")).Append("</ul>");
        if (a.Trades.Length > 0)
            html.Append("<p>").AppendJoin(" · ", a.Trades.Select(t => Link(PublicPaths.Trade(t, a.Governorate),
                a.Governorate is null ? t : $"{t} {At(a.Governorate)}"))).Append("</p>");

        var data = new Dictionary<string, object?>
        {
            ["@context"] = "https://schema.org",
            ["@type"] = "LocalBusiness",
            ["name"] = a.Name,
            ["url"] = site.Absolute(PublicPaths.Artisan(a.Id)),
            ["description"] = description,
            ["image"] = site.Absolute(a.AvatarUrl ?? a.PhotoUrl ?? "/icons/share.png"),
            ["address"] = new Dictionary<string, object?>
            {
                ["@type"] = "PostalAddress", ["addressLocality"] = a.City, ["addressRegion"] = a.Governorate, ["addressCountry"] = "TN"
            }
        };
        if (a.ReviewsCount > 0)
            data["aggregateRating"] = new Dictionary<string, object?>
            {
                ["@type"] = "AggregateRating", ["ratingValue"] = a.Rating, ["reviewCount"] = a.ReviewsCount, ["bestRating"] = 5
            };
        return new PageContent(PublicPaths.Artisan(a.Id), $"{a.Name} – {job} | YedPro", description,
            a.AvatarUrl ?? a.PhotoUrl, html.ToString(), data, "profile");
    }

    public static PageContent Post(PublicPost p)
    {
        var job = $"{p.Trade} {At(p.City)}";
        var description = string.IsNullOrWhiteSpace(p.Text) ? $"Réalisation de {p.AuthorName}, {job}." : Short(p.Text);
        var html = $"<h1>{E(p.AuthorName)}</h1><p>{E(job)} · {p.CreatedAt.ToString("d MMMM yyyy", Fr)}</p><p>{E(p.Text)}</p>"
                   + (p.PhotoUrl is null ? "" : $"<img src=\"{E(p.PhotoUrl)}\" alt=\"{E($"Réalisation de {p.AuthorName}")}\" style=\"max-width:100%\" />")
                   + $"<p>{Link(PublicPaths.Artisan(p.AuthorId), "Voir le profil de " + p.AuthorName)}</p>";
        return new PageContent(PublicPaths.Post(p.Id), $"{p.AuthorName} – {job} | YedPro", description,
            p.PhotoUrl ?? p.AuthorAvatarUrl, html, Type: "article");
    }

    public static PageContent Listing(PublicListing l)
    {
        var price = l.Sold ? "Vendu" : l.Price == 0 ? "Gratuit" : $"{l.Price.ToString("#,0.##", Fr)} DT";
        var facts = $"{price} · {l.City}";
        var html = $"<h1>{E(l.Title)}</h1><p>{E(facts)}</p>"
                   + (l.PhotoUrl is null ? "" : $"<img src=\"{E(l.PhotoUrl)}\" alt=\"{E(l.Title)}\" style=\"max-width:100%\" />")
                   + (string.IsNullOrWhiteSpace(l.Description) ? "" : $"<p>{E(l.Description)}</p>");
        return new PageContent(PublicPaths.Listing(l.Id), $"{l.Title} – {price} | YedPro",
            Short(string.IsNullOrWhiteSpace(l.Description) ? facts : $"{facts}. {l.Description}"), l.PhotoUrl, html, Index: !l.Sold);
    }

    public static PageContent Trade(PublicTrade t, FrontPage site)
    {
        var where = t.Governorate is null ? "en Tunisie" : At(t.Governorate);
        var title = $"{t.Trade} {where}";
        var description = t.Total == 0
            ? $"Aucun artisan pour le moment : {title}."
            : $"{title} : {t.Total.ToString("N0", Fr)} {(t.Total > 1 ? "artisans" : "artisan")} avec avis, photos des réalisations et devis en ligne sur YedPro.";
        var html = new StringBuilder($"<h1>{E(title)}</h1><p>{E(description)}</p><ul>");
        foreach (var a in t.Artisans)
            html.Append($"<li>{Link(PublicPaths.Artisan(a.Id), a.Name)}{(a.City is null ? "" : ", " + E(a.City))}")
                .Append(a.ReviewsCount > 0 ? $" · {Rating(a.Rating)}/5 ({a.ReviewsCount} avis)" : "")
                .Append(a.IsVerified ? " · vérifié" : "").Append("</li>");
        html.Append("</ul><p>").AppendJoin(" · ", t.Governorates.Where(g => g != t.Governorate)
            .Select(g => Link(PublicPaths.Trade(t.Trade, g), $"{t.Trade} {At(g)}"))).Append("</p>");

        var data = new Dictionary<string, object?>
        {
            ["@context"] = "https://schema.org",
            ["@type"] = "ItemList",
            ["name"] = title,
            ["itemListElement"] = t.Artisans.Select((a, i) => new Dictionary<string, object?>
            {
                ["@type"] = "ListItem", ["position"] = i + 1, ["name"] = a.Name, ["url"] = site.Absolute(PublicPaths.Artisan(a.Id))
            }).ToArray()
        };
        // Une page sans artisan n'a pas sa place dans un moteur de recherche.
        return new PageContent(PublicPaths.Trade(t.Trade, t.Governorate), title + " | YedPro", description, null,
            html.ToString(), data, Index: t.Total > 0);
    }

    public static PageContent Missing(string path) => new(path, "Page introuvable | YedPro",
        "Cette page n'existe pas ou n'est plus disponible.", null, "<h1>Page introuvable</h1>", Index: false);

    /// <summary>« à Sfax », mais « au Kef » et « aux Berges du Lac ».</summary>
    public static string At(string place) =>
        place.StartsWith("Le ", StringComparison.Ordinal) ? "au " + place[3..]
        : place.StartsWith("Les ", StringComparison.Ordinal) ? "aux " + place[4..]
        : "à " + place;

    private static string Link(string path, string text) => $"<a href=\"{E(path)}\">{E(text)}</a>";
    private static string Rating(double value) => value.ToString("0.#", Fr);

    private static string Short(string text)
    {
        var flat = string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (flat.Length <= 160) return flat;
        var cut = flat.LastIndexOf(' ', 157);
        return flat[..(cut > 100 ? cut : 157)] + "…";
    }
}
