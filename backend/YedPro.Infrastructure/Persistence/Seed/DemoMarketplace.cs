using Microsoft.EntityFrameworkCore;
using static YedPro.Domain.Marketplace.ListingCategory;
using static YedPro.Domain.Marketplace.ListingCondition;

namespace YedPro.Infrastructure.Persistence.Seed;

/// <summary>
/// Annonces de la marketplace des comptes de démo (@demo.yedpro.tn). Posées une seule fois, quand ces comptes n'en ont aucune.
/// Photos livrées avec le front (frontend/src/pwa/demo/articles, auteurs et licences dans credits.txt).
/// </summary>
public static class DemoMarketplace
{
    private const string Domain = "@" + DemoSeeder.DemoDomain;
    private const string Client = "";

    /// <param name="Trade">Métier du vendeur, ou <see cref="Client"/> pour un particulier.</param>
    /// <param name="HoursAgo">Âge de l'annonce.</param>
    /// <param name="Was">Ancien prix, si le prix a baissé.</param>
    private sealed record Ad(int HoursAgo, string Trade, string Title, decimal Price, ListingCategory Category, ListingCondition Condition,
        string Text, string[] Photos, decimal? Was = null);

    private static readonly Ad[] Ads =
    [
        new(1, "Menuisier", "Porte traditionnelle cloutée, style Sidi Bou Saïd", 1450, DoorsWindows, New,
            "Porte en bois massif à deux battants, faite à la main dans notre atelier. Clous noirs posés un par un, peinture bleue résistante au soleil. Dimensions sur demande, livraison possible.", ["porte-bleue-1", "porte-bleue-2"]),
        new(3, "Maçon", "Bétonnière électrique 160 L", 890, SiteEquipment, Good,
            "Bétonnière solide, moteur révisé cette année. Vendue car nous avons acheté un modèle plus grand. Essai possible sur place.", ["betonniere-1"], 1050),
        new(5, "Carreleur", "Carreaux de ciment motif fleur, 12 m²", 540, Tiles, New,
            "Reste de chantier : carreaux de ciment 20 × 20 cm, jamais posés. Le prix est pour les 12 m². Je peux aussi assurer la pose.", ["zellige-1"]),
        new(7, "Ferronnier", "Salon de jardin en fer forgé : table et 2 chaises", 620, Ironwork, New,
            "Fabriqué à l'atelier, traitement antirouille et peinture blanche au four. Idéal pour une terrasse ou un jardin.", ["salon-1"], 720),
        new(9, "Électricien", "Perceuse-visseuse sans fil 18 V", 145, Tools, LikeNew,
            "Utilisée sur deux chantiers seulement. Batterie en très bon état, chargeur inclus.", ["perceuse-1"]),
        new(12, "Plombier", "Évier en composite avec mitigeur noir", 380, Plumbing, New,
            "Évier neuf avec son mitigeur, encore emballé. Le client a changé d'avis sur la couleur. Pose possible à un prix d'ami.", ["evier-1"]),
        new(16, Client, "Armoire ancienne en bois sculpté", 950, Furniture, Good,
            "Belle armoire de famille à deux portes. Bois massif, serrure d'origine avec sa clé. À venir chercher sur place, il faut être deux pour la porter.", ["armoire-1"]),
        new(20, "Maçon", "Palettes de briques rouges pleines", 310, BuildingMaterials, New,
            "Environ 500 briques par palette, 4 palettes disponibles. Prix par palette. Chargement facile, camion accepté.", ["brique-1", "brique-2"]),
        new(26, "Menuisier", "Table à manger extensible en bois", 780, Furniture, LikeNew,
            "Table extensible de 6 à 8 personnes, plateau verni. Les chaises ne sont pas comprises.", ["table-2", "table-1"], 900),
        new(30, "Ferronnier", "Poste à souder inverter 100 A", 260, Tools, Good,
            "Petit poste léger, pratique pour les travaux à domicile. Câbles et pince de masse fournis.", ["poste-1"]),
        new(32, "Plombier", "Robinet haut pour vasque, finition bronze", 130, Plumbing, New,
            "Modèle d'exposition, jamais utilisé. Va très bien avec une vasque posée. Pose possible.", ["robinet-2"]),
        new(35, "Peintre", "Lot de seaux de peinture murale", 65, Paint, New,
            "Peinture acrylique mate, plusieurs couleurs disponibles. Prix par seau, remise à partir de 5 seaux.", ["peinture-1"]),
        new(41, "Carreleur", "Carrelage beige effet pierre, 25 m²", 625, Tiles, New,
            "Grès cérame 60 × 60 cm, premier choix. 25 m² disponibles, soit 25 DT le m². Idéal pour un salon.", ["carrelage-1"]),
        new(47, "Électricien", "Groupe électrogène portable", 520, Tools, Good,
            "Démarre au premier coup. Pratique pour un chantier sans électricité ou en cas de coupure.", ["groupe-1"], 600),
        new(53, "Ferronnier", "Portail en fer forgé à deux battants", 2400, Ironwork, New,
            "Portail plein en bas, barreaux décorés en haut. Fabrication sur mesure en 3 semaines, pose comprise dans le Grand Tunis.", ["portail-1"]),
        new(60, Client, "Baignoire sur pieds, à rénover", 350, Plumbing, Used,
            "Baignoire ancienne en fonte, émail correct. Très lourde. Je la vends car je passe à une douche.", ["baignoire-1"]),
        new(67, "Menuisier", "Coffre en bois sculpté à la main", 420, Furniture, New,
            "Coffre traditionnel pour la chambre ou l'entrée. Bois massif, fermeture en métal. Une seule pièce disponible.", ["coffre-1", "coffre-2"]),
        new(70, Client, "Caisse à outils en métal, 5 cases", 55, Tools, Good,
            "Vieille caisse solide qui se déplie. Vendue avec les petits outils qui sont dedans.", ["caisse-1"]),
        new(74, "Plombier", "Robinet de cuisine chromé, bec haut", 95, Plumbing, New,
            "Mitigeur neuf avec flexibles et joints. Je peux le poser le jour même.", ["robinet-1"], 120),
        new(82, "Électricien", "Tourets de câble électrique", 180, Electrical, New,
            "Fins de tourets, longueurs de 30 à 80 mètres. Prix par lot, à voir sur place.", ["cable-1", "cable-2"]),
        new(90, "Maçon", "Ciment en sacs, 20 sacs disponibles", 17, BuildingMaterials, New,
            "Sacs stockés au sec, date récente. Prix par sac, livraison possible à partir de 10 sacs.", ["ciment-1"]),
        new(98, "Menuisier", "Guéridon octogonal en bois, style arabesque", 240, Furniture, New,
            "Petite table à arcades, faite à la main. Parfaite pour servir le thé dans un salon traditionnel.", ["gueridon-1"]),
        new(108, "Peintre", "Compresseur double cuve pour peinture", 330, Tools, LikeNew,
            "Silencieux et léger, livré avec son tuyau spirale. Très bon pour les finitions au pistolet.", ["compresseur-1"]),
        new(112, "Ferronnier", "Grille de fenêtre en fer forgé, fleurs dorées", 340, Ironwork, New,
            "Faite sur mesure, prête à sceller. Prix pour une fenêtre de 120 × 100 cm, pose en supplément.", ["grille-1"], 390),
        new(119, "Maçon", "Fer à béton, barres de 12 mètres", 28, BuildingMaterials, New,
            "Diamètres 10 et 12 mm, reste de chantier. Prix par barre. À retirer avec un camion plateau.", ["fer-1", "fer-2"]),
        new(130, Client, "Mallette à outils complète", 210, Tools, LikeNew,
            "Mallette en aluminium avec clés, tournevis, pinces et marteau. Reçue en cadeau, presque jamais ouverte.", ["mallette-1"]),
        new(142, "Ferronnier", "Rampe d'escalier en fer forgé", 190, Ironwork, New,
            "Fabrication et pose sur mesure. Prix par mètre. Je me déplace pour prendre les mesures.", ["rampe-1"]),
        new(155, "Électricien", "Lustre oriental ajouré", 270, Electrical, New,
            "Suspension en métal ajouré, belle lumière chaude. Branchement offert si vous habitez dans le même gouvernorat.", ["lustre-1"], 320),
        new(168, "Menuisier", "Panneaux de contreplaqué 18 mm", 72, Wood, New,
            "Panneaux 250 × 122 cm, qualité meuble. Prix par panneau, découpe possible à l'atelier.", ["contreplaque-1", "contreplaque-2"]),
        new(182, "Carreleur", "Carreaux jaunes et bleus peints à la main", 160, Tiles, Used,
            "Anciens carreaux récupérés lors d'une rénovation, environ 3 m². Parfaits pour une crédence ou un dessus de table.", ["zellige-2", "zellige-3"]),
        new(197, "Maçon", "Brouette de chantier bleue", 85, SiteEquipment, LikeNew,
            "Cuve en acier, roue gonflable. Elle n'a presque pas servi.", ["brouette-1"]),
        new(213, "Plombier", "WC complet avec réservoir", 220, Plumbing, Good,
            "Démonté proprement lors d'une rénovation. Aucune fissure, mécanisme de chasse changé.", ["wc-1"]),
        new(230, "Électricien", "Interrupteurs en laiton, style ancien", 35, Electrical, New,
            "Interrupteurs va-et-vient en laiton brossé. 14 pièces disponibles, prix par pièce.", ["interrupteur-1"]),
        new(248, "Menuisier", "Porte en bois massif avec son cadre", 480, DoorsWindows, Good,
            "Porte d'entrée 210 × 85 cm. Poignée en fer forgé en option.", ["porte-1", "poignee-1"], 560),
        new(268, "Peintre", "Lot de rouleaux et recharges", 30, Paint, New,
            "Deux montures et quatre recharges en mousse. Parfait pour repeindre un petit meuble ou une porte.", ["rouleau-1", "rouleau-2"]),
        new(290, "Maçon", "Gravier en big bag", 60, BuildingMaterials, New,
            "Gravier 8/15 lavé, environ 1 tonne. Livraison possible autour de chez moi.", ["gravier-1"]),
        new(315, "Ferronnier", "Chaises de jardin en métal", 110, Ironwork, Good,
            "Deux modèles, repeints cette année. Prix par chaise.", ["chaise-1", "chaise-2"]),
        new(340, "Plombier", "Évier double bac en cuivre", 690, Plumbing, New,
            "Évier en cuivre martelé, travail d'artisan. Il donne tout de suite du caractère à une cuisine.", ["evier-2"], 780),
        new(365, "Maçon", "Petite bétonnière jaune", 450, SiteEquipment, Used,
            "Elle a bien travaillé, mais tourne toujours très bien. Idéale pour une clôture ou une petite dalle.", ["betonniere-2"]),
        new(395, "Carreleur", "Carrelage gris pour extérieur, 18 m²", 0, Tiles, Used,
            "Je le donne : carreaux démontés d'une terrasse, à nettoyer. À venir chercher avant la fin du mois.", ["carrelage-2"]),
        new(430, "Peintre", "Perforateur sans fil avec sa batterie", 390, Tools, Good,
            "Puissant, passe dans le béton sans effort. Vendu avec une batterie et son coffret.", ["perforateur-1"])
    ];

    public static async Task ApplyAsync(AppDbContext db, string? frontendUrl)
    {
        if (await db.Listings.AnyAsync(l => l.Seller.Email!.EndsWith(Domain))) return;
        var site = (frontendUrl ?? "http://localhost:4200").TrimEnd('/') + "/demo/articles/";

        // Une annonce par vendeur, le métier de l'article ; à défaut, le premier compte revient.
        var sellers = new Dictionary<string, List<(Guid Id, int CityId)>>();
        foreach (var trade in Ads.Select(a => a.Trade).Distinct())
        {
            var users = db.Users.AsNoTracking().Where(u => u.Email!.EndsWith(Domain) && u.CityId != null);
            users = trade == Client
                ? users.Where(u => u.ArtisanProfile == null)
                : users.Where(u => u.ArtisanProfile!.ArtisanTrades.Any(t => t.Trade.Name == trade));
            sellers[trade] = (await users.OrderBy(u => u.Email).Take(12).Select(u => new { u.Id, u.CityId }).ToListAsync())
                .Select(u => (u.Id, u.CityId!.Value)).ToList();
        }

        db.ChangeTracker.Clear();
        db.ChangeTracker.AutoDetectChangesEnabled = true; // DemoSeeder le coupe pour aller plus vite
        var now = DateTime.UtcNow;
        var turns = new Dictionary<string, int>();
        var taken = new HashSet<Guid>();
        var count = 0;
        foreach (var ad in Ads)
        {
            var candidates = sellers[ad.Trade];
            if (candidates.Count == 0) continue;
            var turn = turns[ad.Trade] = turns.GetValueOrDefault(ad.Trade, -1) + 1;
            var free = candidates.FindIndex(c => !taken.Contains(c.Id));
            var seller = candidates[free >= 0 ? free : turn % candidates.Count];
            taken.Add(seller.Id);
            db.Listings.Add(Listing.ForDemo(seller.Id,
                new ListingContent(ad.Title, ad.Price, ad.Category, ad.Condition, seller.CityId, ad.Text, ad.Photos.Select(p => $"{site}{p}.jpg").ToList()),
                ad.Was, now.AddHours(-ad.HoursAgo).AddMinutes(-count++ * 7 % 60)));
        }
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        if (count > 0) Console.WriteLine($"[DemoMarketplace] {count} annonces ajoutées.");
    }

    /// <summary>
    /// D'autres artisans de démo, partout dans le pays, ont eux aussi une annonce. Plus anciennes que celles d'<see cref="Ads"/>,
    /// elles ne prennent pas leur place en haut de la marketplace. Fait une seule fois, après <see cref="DemoTunisia"/>.
    /// </summary>
    public static async Task AddMoreAsync(AppDbContext db, string? frontendUrl)
    {
        const int most = 320, firstDay = 19, lastDay = 150;
        var existing = await db.Listings.CountAsync(l => l.Seller.Email!.EndsWith(Domain));
        if (existing == 0 || existing > Ads.Length + 5) return;

        var free = await db.ArtisanTrades.AsNoTracking()
            .Where(t => t.ArtisanProfile.User.Email!.EndsWith(Domain) && t.ArtisanProfile.User.CityId != null
                && !db.Listings.Any(l => l.SellerId == t.ArtisanProfileUserId))
            .OrderBy(t => t.ArtisanProfileUserId)
            .Select(t => new { Id = t.ArtisanProfileUserId, Trade = t.Trade.Name, CityId = t.ArtisanProfile.User.CityId!.Value, t.ArtisanProfile.User.CreatedAt })
            .ToListAsync();
        // Ni les dons, ni les articles qui parlent d'une seule région.
        var ads = Ads.Where(a => a.Trade != Client && a.Price > 0 && !a.Text.Contains("Grand Tunis")).ToList();
        var sellers = free.ToLookup(s => s.Trade);
        var site = (frontendUrl ?? "http://localhost:4200").TrimEnd('/') + "/demo/articles/";
        var target = Math.Min(most, free.Select(s => s.Id).Distinct().Count() / 4);

        db.ChangeTracker.Clear();
        db.ChangeTracker.AutoDetectChangesEnabled = true;
        var rng = new Random(2032);
        var now = DateTime.UtcNow;
        var taken = new HashSet<Guid>();
        for (var i = 0; taken.Count < target && i < target * 3; i++)
        {
            var ad = ads[i % ads.Count];
            var at = now.AddDays(-rng.Next(firstDay, lastDay)).AddMinutes(-rng.Next(24 * 60));
            var candidates = sellers[ad.Trade].Where(s => s.CreatedAt < at && !taken.Contains(s.Id)).ToList();
            if (candidates.Count == 0) continue;
            var seller = candidates[rng.Next(candidates.Count)];
            taken.Add(seller.Id);
            var price = Math.Max(5, Math.Round(ad.Price * (0.85m + rng.Next(31) / 100m) / 5) * 5);
            var listing = Listing.ForDemo(seller.Id, new ListingContent(ad.Title, price, ad.Category, ad.Condition, seller.CityId, ad.Text,
                ad.Photos.Select(p => $"{site}{p}.jpg").ToList()), null, at);
            var state = rng.Next(100);
            if (state < 22) listing.ChangeStatusBy(seller.Id, state < 16 ? ListingStatus.Sold : ListingStatus.Reserved);
            db.Listings.Add(listing);
        }
        await db.SaveChangesAsync(); // sans l'unité de travail : personne n'est notifié
        db.ChangeTracker.Clear();
        if (taken.Count > 0) Console.WriteLine($"[DemoMarketplace] {taken.Count} annonces de plus, une par artisan.");
    }
}
