using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Seed;

/// <summary>
/// Contenu des comptes de démo (@demo.yedpro.tn) : réalisations de chaque métier, avant/après, stories et noms d'artisans.
/// Photos et vidéos livrées avec le front (frontend/src/pwa/demo, auteurs et licences dans credits.txt).
/// Lancé à chaque démarrage : ne touche que les comptes de démo, et seulement ce qui n'est pas encore à jour.
/// </summary>
public static class DemoShowcase
{
    /// <summary>Image d'attente posée par <see cref="DemoSeeder"/> : sa publication ou sa story reçoit une vraie réalisation.</summary>
    public const string Placeholder = "https://picsum.photos/";

    private const string Domain = "@" + DemoSeeder.DemoDomain;

    /// <summary>Un chantier : le texte décrit les médias qui l'accompagnent.</summary>
    private sealed record Work(string Text, params string[] Media);

    private sealed record Makeover(string Title, string Text, string Before, string After);

    /// <summary>Ce que montre un métier ; <paramref name="Business"/> sert au nom des sociétés (« Plomberie Trabelsi »).</summary>
    private sealed record Showcase(string Business, Work[] Works, Makeover[] Makeovers);

    private static readonly Makeover Facade = new("Ravalement de façade d'un immeuble",
        "Échafaudage, reprise des fissures, puis deux couches de peinture de façade.", "peintre/avant-1.jpg", "peintre/apres-1.jpg");

    private static readonly Makeover Render = new("Enduit de façade refait à neuf",
        "Ancien enduit décollé retiré, puis nouvel enduit au ciment autour de la fenêtre.", "platre/6.jpg", "platre/5.jpg");

    private static readonly Dictionary<string, Showcase> Trades = new()
    {
        ["peintre"] = new("Peinture",
        [
            new("Peinture d'une chambre en jaune clair : sous-couche, puis deux couches au rouleau. #peinture #chambre", "peintre/1.jpg", "peintre/7.jpg"),
            new("Plafond et murs remis en blanc avant l'emménagement. Meubles et sols bien protégés. #peinture #plafond", "peintre/2.jpg"),
            new("Travail en hauteur aujourd'hui : reprise de la façade autour des fenêtres. #façade #peinture", "peintre/3.jpg"),
            new("Façade d'une villa repeinte à deux, terminée en trois jours. #façade #villa", "peintre/4.jpg"),
            new("Rénovation d'un balcon : ponçage, enduit et peinture extérieure. #balcon #rénovation", "peintre/5.jpg"),
            new("Préparation des couleurs avant de commencer. Bonne peinture, bon résultat ! #couleurs #peinture", "peintre/6.jpg", "peintre/8.jpg"),
            new("Ravalement terminé, l'immeuble a retrouvé son éclat. #ravalement #façade", "peintre/apres-1.jpg")
        ], [Facade]),
        ["ferronnier"] = new("Fer Forgé",
        [
            new("Portail en fer forgé posé cette semaine, fait entièrement à l'atelier. #ferforgé #portail", "ferronnier/4.jpg"),
            new("Garde-corps avec volutes et motifs dorés. #ferforgé #gardecorps", "ferronnier/1.jpg"),
            new("Pose d'une structure métallique sur une maison en construction. #soudure #chantier", "ferronnier/video-1.mp4"),
            new("Grande porte bleue restaurée, avec son imposte en fer forgé. #porte #restauration", "ferronnier/2.jpg"),
            new("Portail et clôture assortis pour une villa. #portail #clôture", "ferronnier/3.jpg"),
            new("Journée soudure à l'atelier. La sécurité d'abord ! #soudure #atelier", "ferronnier/7.jpg"),
            new("Grille d'entrée ancienne remise en état. #ferforgé #restauration", "ferronnier/5.jpg", "ferronnier/6.jpg"),
            new("Grille décorative sur mesure, motifs feuilles et fleurs. #ferforgé #surmesure", "ferronnier/8.jpg")
        ], [new("Portail en fer forgé, de l'atelier à la pose", "Soudure et assemblage à l'atelier, puis pose chez le client.", "ferronnier/7.jpg", "ferronnier/4.jpg")]),
        ["platre"] = new("Staff et Plâtre",
        [
            new("Faux plafond avec lumière indirecte et meuble télé en plâtre. #fauxplafond #salon", "platre/7.jpg"),
            new("Plafond de salon avec rosace et spots intégrés. #plafond #décoration", "platre/8.jpg"),
            new("Moulures en staff posées à la main, avant peinture. #staff #moulures", "platre/9.jpg"),
            new("Enduit de finition au plâtre, bien lisse, prêt à peindre. #plâtre #enduit", "platre/1.jpg"),
            new("Enduit au ciment sur un mur en brique. #enduit #rénovation", "platre/2.jpg", "platre/3.jpg"),
            new("Restauration d'une corniche ancienne, petit à petit. #corniche #restauration", "platre/4.jpg"),
            new("Enduit de façade refait autour de la fenêtre. #façade #enduit", "platre/5.jpg", "platre/6.jpg")
        ], [Render, new("Plafond décoratif en staff", "Murs repris, puis plafond avec moulures en staff.", "platre/3.jpg", "platre/9.jpg")]),
        ["menuisier"] = new("Menuiserie",
        [
            new("Cuisine sur mesure livrée : rangements jusqu'au plafond et îlot central. #cuisine #surmesure", "menuisier/9.jpg"),
            new("Rabotage des planches pour un nouveau projet. #menuiserie #atelier", "menuisier/video-1.mp4"),
            new("Fabrication de meubles à l'atelier, tout est fait à la main. #bois #artisanat", "menuisier/3.jpg", "menuisier/1.jpg"),
            new("Découpe précise à la scie circulaire. #menuiserie #bois", "menuisier/video-2.mp4"),
            new("Une porte ancienne en cours de restauration. #porte #restauration", "menuisier/4.jpg"),
            new("Pose de plinthes et de baguettes chez un client. #pose #finition", "menuisier/8.jpg"),
            new("Assemblage et serrage : la patience fait la solidité. #bois #atelier", "menuisier/6.jpg", "menuisier/7.jpg"),
            new("Journée bien remplie à l'atelier. #menuiserie #atelier", "menuisier/5.jpg", "menuisier/2.jpg")
        ], [new("Cuisine sur mesure", "Ancienne pièce entièrement vidée, puis cuisine équipée fabriquée à l'atelier.", "menuisier/avant-1.jpg", "menuisier/9.jpg")]),
        ["plombier"] = new("Plomberie",
        [
            new("Douche à l'italienne terminée, robinetterie dorée et mosaïque. #salledebain #douche", "plombier/9.jpg"),
            new("Salle de bain complète, effet marbre. #salledebain #rénovation", "plombier/8.jpg"),
            new("Remplacement d'une évacuation : plus aucune fuite. #plomberie #dépannage", "plombier/2.jpg", "plombier/3.jpg"),
            new("Soudure de tubes en cuivre avant la pose. #cuivre #plomberie", "plombier/4.jpg"),
            new("Réparation d'une conduite d'eau dans la rue, vue d'en haut. #canalisation #chantier", "plombier/video-1.mp4"),
            new("Distribution d'eau d'un immeuble : chaque appartement a sa vanne. #plomberie #immeuble", "plombier/5.jpg"),
            new("Siphon et arrivées d'eau changés sous un lavabo. #dépannage #lavabo", "plombier/7.jpg"),
            new("Contrôle de la pression et entretien de l'installation. #entretien #chauffage", "plombier/1.jpg", "plombier/6.jpg"),
            new("Cabine de douche et WC posés en deux jours. #douche #salledebain", "plombier/11.jpg")
        ], [new("Salle de bain entièrement refaite", "Dépose de l'ancienne installation, nouvelle plomberie et nouvelle douche.", "plombier/avant-1.jpg", "plombier/8.jpg")]),
        ["carreleur"] = new("Carrelage",
        [
            new("Terrasse carrelée, couleur terre cuite. #terrasse #carrelage", "carreleur/8.jpg"),
            new("Panneau de zellige traditionnel posé en équipe. Un vrai plaisir ! #zellige #tradition", "carreleur/10.jpg"),
            new("Pose d'un grand sol, carreau par carreau. #carrelage #sol", "carreleur/1.jpg", "carreleur/2.jpg"),
            new("Salle de bain en marron et blanc, frise en mosaïque. #salledebain #faïence", "carreleur/6.jpg"),
            new("Sol de douche avec pente vers l'évacuation. #douche #carrelage", "carreleur/7.jpg"),
            new("Grands carreaux clairs dans un salon. #salon #carrelage", "carreleur/9.jpg"),
            new("Chantier en cours : sol et murs d'un local. #chantier #carrelage", "carreleur/3.jpg", "carreleur/4.jpg", "carreleur/5.jpg")
        ], [new("Terrasse carrelée", "Dalle en béton nettoyée et nivelée, puis carrelage extérieur antidérapant.", "carreleur/avant-1.jpg", "carreleur/8.jpg")]),
        ["electricien"] = new("Électricité",
        [
            new("Tableau électrique neuf : chaque circuit est protégé. #tableauélectrique #sécurité", "electricien/1.jpg"),
            new("Raccordement d'un appareil en hauteur. #électricité #chantier", "electricien/8.jpg"),
            new("Armoire de commande montée et testée à l'atelier. #armoire #électricité", "electricien/3.jpg", "electricien/4.jpg"),
            new("Disjoncteurs changés dans un ancien tableau. #dépannage #disjoncteur", "electricien/9.jpg", "electricien/2.jpg"),
            new("Prises et interrupteurs remplacés dans tout l'appartement. #prises #rénovation", "electricien/5.jpg", "electricien/7.jpg"),
            new("Contrôle d'une grande armoire électrique avant remise en service. #contrôle #sécurité", "electricien/10.jpg"),
            new("Petit détail, belle finition : interrupteur sur mur en brique. #finition #électricité", "electricien/6.jpg")
        ], [new("Installation électrique remise aux normes", "Anciens fils retirés, puis nouveau tableau avec protections.", "electricien/avant-1.jpg", "electricien/1.jpg")]),
        ["macon"] = new("Bâtiment",
        [
            new("Coulage de la dalle aujourd'hui, avec la pompe à béton. #dalle #construction", "macon/video-1.mp4"),
            new("Montage des murs en brique rouge. #brique #maçonnerie", "macon/1.jpg", "macon/2.jpg"),
            new("Mur en parpaing bien d'aplomb. #maçonnerie #construction", "macon/7.jpg", "macon/5.jpg"),
            new("Muret en brique avec couronnement en pierre. #muret #extérieur", "macon/4.jpg"),
            new("Béton livré ce matin, ferraillage prêt. #béton #chantier", "macon/6.jpg"),
            new("Lissage du béton à la main, pour un sol parfait. #béton #finition", "macon/3.jpg"),
            new("Cloisons en brique : le chantier avance bien. #brique #chantier", "macon/8.jpg")
        ], [Render, Facade])
    };

    private static Showcase? Of(string slug) => Trades.GetValueOrDefault(slug switch
    {
        "staffeur-platrier" => "platre",
        "maçon" => "macon",
        _ => slug
    });

    /// <summary>Textes généraux des premiers jeux de démo (suivis ou non de hashtags) : remplacés par un texte du métier.</summary>
    private static readonly string[] OldTexts =
    [
        "Chantier terminé cette semaine, très content du résultat ! 👌", "Petite rénovation de salle de bain à Tunis.",
        "Installation réalisée dans les délais. Merci au client pour sa confiance.", "Avant / après : la différence parle d'elle-même.",
        "Nouveau projet livré aujourd'hui. Qualité garantie !", "Finitions soignées pour cette cuisine sur mesure.",
        "Intervention rapide ce matin, problème résolu.", "Fier du travail accompli sur ce chantier."
    ];

    public static async Task ApplyAsync(AppDbContext db, IConfiguration config)
    {
        if (!await db.Users.AnyAsync(u => u.Email!.EndsWith(Domain))) return;

        db.ChangeTracker.Clear();
        db.ChangeTracker.AutoDetectChangesEnabled = true; // DemoSeeder le coupe pour aller plus vite
        var site = (config["App:FrontendUrl"] ?? "http://localhost:4200").TrimEnd('/') + "/demo/";
        var trades = (await db.Trades.AsNoTracking().ToListAsync())
            .Where(t => Of(t.Slug) is not null).ToDictionary(t => t.Id, t => Of(t.Slug)!);
        // Métier principal de chaque artisan de démo : celui de ses publications, sinon le premier de sa fiche.
        var main = (await db.ArtisanTrades.Where(t => t.ArtisanProfile.User.Email!.EndsWith(Domain))
                .Select(t => new
                {
                    t.ArtisanProfileUserId, t.TradeId,
                    Posted = db.Posts.Any(p => p.AuthorId == t.ArtisanProfileUserId && p.TradeId == t.TradeId)
                }).ToListAsync())
            .Where(t => trades.ContainsKey(t.TradeId))
            .GroupBy(t => t.ArtisanProfileUserId)
            .ToDictionary(g => g.Key, g => trades[g.OrderByDescending(t => t.Posted).ThenBy(t => t.TradeId).First().TradeId]);

        await RenameArtisansAsync(db, main);
        await FillPostsAsync(db, trades, site);
        await FillStoriesAsync(db, main, site);
        await FillPortfoliosAsync(db, main, site);
    }

    /// <summary>Nom d'un artisan de démo : un homme ou, une fois sur trois, une société (<paramref name="slug"/> : son métier).</summary>
    public static (string Name, bool Company) ArtisanName(string last, string? slug, Random rng) =>
        ArtisanName(last, slug is null ? null : Of(slug), rng);

    private static (string Name, bool Company) ArtisanName(string last, Showcase? trade, Random rng)
    {
        if (trade is null || rng.Next(3) > 0)
            return ($"{DemoSeeder.MaleFirstNames[rng.Next(DemoSeeder.MaleFirstNames.Length)]} {last}", false);
        return (rng.Next(4) switch
        {
            0 => $"Société {last} {trade.Business}",
            1 => $"{last} & Fils",
            2 => $"{trade.Business} {last}",
            _ => $"Ets {last} & Frères"
        }, true);
    }

    /// <summary>Les premiers jeux de démo donnaient des prénoms féminins à des artisans : ils deviennent un homme ou une société.</summary>
    private static async Task RenameArtisansAsync(AppDbContext db, Dictionary<Guid, Showcase> main)
    {
        var profiles = (await db.ArtisanProfiles.Include(p => p.User).Where(p => p.User.Email!.EndsWith(Domain)).ToListAsync())
            .Where(p => DemoSeeder.FemaleFirstNames.Contains(p.User.FullName.Split(' ')[0])).OrderBy(p => p.User.Email).ToList();
        var rng = new Random(2029);
        foreach (var profile in profiles)
        {
            var last = profile.User.FullName[(profile.User.FullName.IndexOf(' ') + 1)..];
            (profile.User.FullName, var company) = ArtisanName(last, main.GetValueOrDefault(profile.UserId), rng);
            if (company) profile.Bio = DemoSeeder.CompanyBio;
        }
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        if (profiles.Count > 0) Console.WriteLine($"[DemoShowcase] {profiles.Count} artisans renommés.");
    }

    /// <summary>
    /// Les publications d'un même métier se partagent les chantiers à tour de rôle, de la plus récente à la plus ancienne :
    /// le fil ne montre pas deux fois de suite le même, et un artisan ne publie pas deux fois le même chantier.
    /// </summary>
    private static async Task FillPostsAsync(AppDbContext db, Dictionary<int, Showcase> trades, string site)
    {
        var todo = (await db.Posts
                .Where(p => p.SharedPostId == null && p.Author.Email!.EndsWith(Domain) && !p.Photos.Any(f => f.Url.Contains("/uploads/")))
                .OrderByDescending(p => p.CreatedAt)
                .Select(p => new
                {
                    p.Id, p.AuthorId, p.TradeId, p.Description,
                    TextOnly = p.Background != null,
                    Waiting = p.Photos.Any(f => f.Url.StartsWith(Placeholder))
                })
                .ToListAsync())
            .Where(p => trades.ContainsKey(p.TradeId)
                && (p.Waiting || p.Description.Length == 0 || OldTexts.Contains(p.Description.Split(" #")[0])))
            .ToList();
        if (todo.Count == 0) return;

        var turns = new Dictionary<int, int>();
        var used = new HashSet<(Guid, Work)>();
        var chosen = new Dictionary<Guid, Work>();
        foreach (var post in todo)
        {
            var works = trades[post.TradeId].Works;
            var turn = turns.GetValueOrDefault(post.TradeId);
            turns[post.TradeId] = turn + 1;
            var next = Enumerable.Range(turn, works.Length).Select(i => works[i % works.Length]).ToList();
            var work = next.FirstOrDefault(w => !used.Contains((post.AuthorId, w))) ?? next[0];
            used.Add((post.AuthorId, work));
            chosen[post.Id] = work;
        }

        foreach (var batch in todo.Chunk(500))
        {
            var ids = batch.Select(p => p.Id).ToArray();
            var textOnly = batch.Where(p => p.TextOnly).Select(p => p.Id).ToHashSet();
            await using var tx = await db.Database.BeginTransactionAsync();
            await db.PostPhotos.Where(f => ids.Contains(f.PostId)).ExecuteDeleteAsync();
            await db.PostHashtags.Where(h => ids.Contains(h.PostId)).ExecuteDeleteAsync();
            foreach (var post in await db.Posts.Where(p => ids.Contains(p.Id)).ToListAsync())
            {
                var work = chosen[post.Id];
                post.Description = work.Text;
                post.IndexHashtags();
                if (!textOnly.Contains(post.Id))
                    db.PostPhotos.AddRange(post.AddPhotos(post.AuthorId, work.Media.Select(m => site + m).ToList()).Value);
            }
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            db.ChangeTracker.Clear();
        }
        Console.WriteLine($"[DemoShowcase] {todo.Count} publications avec des réalisations de leur métier.");
    }

    /// <summary>Stories : le métier de l'auteur, et au moins huit visibles après chaque démarrage (d'anciennes sont remises au jour).</summary>
    private static async Task FillStoriesAsync(AppDbContext db, Dictionary<Guid, Showcase> main, string site)
    {
        const int wanted = 8;
        var now = DateTime.UtcNow;

        void Fill(Story story, Showcase trade, int turn)
        {
            var work = trade.Works[turn % trade.Works.Length];
            story.MediaUrl = site + work.Media[0];
            story.Caption = work.Text.Split(" #")[0];
        }

        var turn = 0;
        foreach (var story in await db.Stories.Where(s => s.MediaUrl.StartsWith(Placeholder)).ToListAsync())
            if (main.TryGetValue(story.AuthorId, out var trade)) Fill(story, trade, turn++);
        await db.SaveChangesAsync();

        var active = await db.Stories.Where(s => s.ExpiresAt > now && s.Author.Email!.EndsWith(Domain)).Select(s => s.AuthorId).ToListAsync();
        if (active.Count < wanted)
        {
            var expired = await db.Stories.Where(s => s.ExpiresAt <= now && s.MediaUrl.StartsWith(site) && s.Author.Email!.EndsWith(Domain))
                .OrderByDescending(s => s.ExpiresAt).ThenBy(s => s.Id).Take(wanted).ToListAsync();
            // Un métier différent à chaque story, tant que c'est possible.
            var authors = main.Where(m => !active.Contains(m.Key)).OrderBy(m => m.Key)
                .GroupBy(m => m.Value).SelectMany(g => g.Select((m, i) => (Id: m.Key, Trade: m.Value, Rank: i)))
                .OrderBy(a => a.Rank).Take(wanted - active.Count).ToList();
            for (var i = 0; i < authors.Count; i++)
            {
                var story = expired.ElementAtOrDefault(i);
                if (story is null) db.Stories.Add(story = new Story());
                story.AuthorId = authors[i].Id;
                Fill(story, authors[i].Trade, authors[i].Rank);
                story.CreatedAt = now.AddMinutes(-25 * (i + 1));
                story.ExpiresAt = now.AddDays(3);
            }
            await db.SaveChangesAsync();
        }
        db.ChangeTracker.Clear();
    }

    /// <summary>Avant/après de chaque artisan de démo qui n'en a pas (une seule fois : ceux qu'il retire ne reviennent pas).</summary>
    private static async Task FillPortfoliosAsync(AppDbContext db, Dictionary<Guid, Showcase> main, string site)
    {
        if (await db.PortfolioItems.AnyAsync(p => p.BeforeUrl.StartsWith(site))) return;
        var having = (await db.PortfolioItems.Select(p => p.ArtisanId).Distinct().ToListAsync()).ToHashSet();
        var now = DateTime.UtcNow;
        var rng = new Random(2030);
        var items = main.Where(m => !having.Contains(m.Key))
            .SelectMany(m => m.Value.Makeovers.Select(x =>
                PortfolioItem.ForDemo(m.Key, x.Title, x.Text, site + x.Before, site + x.After, now.AddDays(-rng.Next(3, 200)))))
            .ToList();
        await using var tx = await db.Database.BeginTransactionAsync();
        foreach (var batch in items.Chunk(1000))
        {
            db.PortfolioItems.AddRange(batch);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
        }
        await tx.CommitAsync();
        Console.WriteLine($"[DemoShowcase] {items.Count} avant/après ajoutés.");
    }
}
