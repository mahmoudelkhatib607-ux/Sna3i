using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Seed;

/// <summary>
/// Les comptes de démo (@demo.yedpro.tn) vivent dans les 24 gouvernorats, selon leur population, et ont un an de demandes de
/// travaux et de devis : la carte et les courbes du tableau de bord ont quelque chose à montrer.
/// Fait une seule fois, au démarrage. Les vrais comptes ne sont pas touchés et personne n'est notifié.
/// </summary>
public static class DemoTunisia
{
    private const string Domain = "@" + DemoSeeder.DemoDomain;
    private static readonly string[] GrandTunis = ["Tunis", "Ariana", "Ben Arous", "Manouba"];

    /// <param name="People">Habitants, en milliers (ordre de grandeur).</param>
    /// <param name="Demand">Demandes par habitant : plus fort là où les artisans sont rares.</param>
    private sealed record Place(string Governorate, int People, double Demand = 1);

    private static readonly Place[] Places =
    [
        new("Tunis", 1075), new("Ariana", 668), new("Ben Arous", 722, 0.95), new("Manouba", 420), new("Nabeul", 863, 0.85),
        new("Zaghouan", 190, 1.3), new("Bizerte", 600, 0.9), new("Béja", 304, 1.2), new("Jendouba", 404, 1.7), new("Le Kef", 239, 1.3),
        new("Siliana", 216, 1.6), new("Sousse", 763, 0.9), new("Monastir", 611, 0.75), new("Mahdia", 442), new("Sfax", 1047, 0.8),
        new("Kairouan", 600, 1.5), new("Kasserine", 460, 2.1), new("Sidi Bouzid", 460, 1.8), new("Gabès", 412), new("Médenine", 525, 1.05),
        new("Tataouine", 150, 1.5), new("Gafsa", 355, 1.5), new("Tozeur", 120, 1.1), new("Kébili", 170, 1.4)
    ];

    /// <summary>Demande type d'un métier ; <paramref name="Share"/> : part de ce métier dans les demandes.</summary>
    private sealed record Need(string Trade, int Share, (string Title, string Text, int Budget)[] Jobs);

    private static readonly Need[] Needs =
    [
        new("Plombier", 22,
        [
            ("Fuite sous l'évier de la cuisine", "L'eau coule doucement sous l'évier depuis deux jours. Il faut changer le siphon et vérifier les joints.", 120),
            ("Remplacer un chauffe-eau", "Mon chauffe-eau ne chauffe plus. Je cherche quelqu'un pour le démonter et poser le nouveau.", 350),
            ("Refaire la plomberie d'une salle de bain", "Salle de bain de 5 m² : déplacer la douche, poser un lavabo et un WC.", 1800)
        ]),
        new("Électricien", 18,
        [
            ("Ajouter des prises dans le salon", "Quatre prises à ajouter dans le salon et une dans l'entrée. Murs en brique.", 260),
            ("Le disjoncteur saute souvent", "Le courant se coupe quand le four et la climatisation marchent ensemble. Contrôle du tableau demandé.", 150),
            ("Installer l'éclairage d'une terrasse", "Terrasse de 30 m², six points lumineux et un interrupteur à l'intérieur.", 600)
        ]),
        new("Peintre", 16,
        [
            ("Peindre un appartement S+2", "Murs et plafonds à peindre en blanc, environ 180 m². L'appartement est vide.", 2200),
            ("Repeindre une façade", "Façade d'une maison à un étage, avec quelques fissures à reprendre avant la peinture.", 3500),
            ("Peindre une chambre d'enfant", "Une chambre de 12 m², deux couleurs. Les meubles seront sortis.", 450)
        ]),
        new("Maçon", 15,
        [
            ("Construire un mur de clôture", "Mur de 18 mètres de long et 2 mètres de haut, fondations comprises.", 4200),
            ("Ouvrir un passage entre deux pièces", "Ouverture entre la cuisine et le salon, avec un linteau. Mur en brique.", 1300),
            ("Dalle en béton pour une terrasse", "Dalle de 25 m² à couler derrière la maison. Accès facile pour les camions.", 2600)
        ]),
        new("Carreleur", 11,
        [
            ("Poser du carrelage dans un salon", "28 m² de grès cérame, déjà acheté. L'ancien sol est à retirer.", 900),
            ("Faïence de cuisine", "Environ 9 m² de faïence au-dessus du plan de travail.", 380)
        ]),
        new("Menuisier", 10,
        [
            ("Cuisine en bois sur mesure", "Cuisine en L de 3,5 m, meubles hauts et bas. Je peux envoyer les mesures.", 5200),
            ("Porte d'entrée à remplacer", "Porte en bois massif de 210 × 90 cm avec sa serrure.", 850)
        ]),
        new("Ferronnier", 5,
        [
            ("Portail en fer forgé pour une villa", "Portail à deux battants de 3,20 m, avec une petite porte à côté.", 3800),
            ("Grilles pour trois fenêtres", "Trois fenêtres de 120 × 100 cm au rez-de-chaussée, modèle simple.", 780)
        ]),
        new("Staffeur/Plâtrier", 3,
        [
            ("Faux plafond avec éclairage", "Faux plafond pour un salon de 22 m², avec une corniche et des spots.", 1500)
        ])
    ];

    public static async Task ApplyAsync(AppDbContext db)
    {
        db.ChangeTracker.Clear();
        await SpreadAsync(db);
        await AddJobsAsync(db);
    }

    /// <summary>Déplace les comptes de démo, avec leurs publications et leurs annonces, tant que tout le pays n'est pas couvert.</summary>
    private static async Task SpreadAsync(AppDbContext db)
    {
        var demo = await db.Users.AsNoTracking().Where(u => u.Email!.EndsWith(Domain)).OrderBy(u => u.Id)
            .Select(u => new
            {
                u.Id, Artisan = u.ArtisanProfile != null, Governorate = u.City != null ? u.City.Governorate : null,
                // Une annonce qui parle du Grand Tunis garde son vendeur sur place.
                Stays = db.Listings.Any(l => l.SellerId == u.Id && l.Description!.Contains("Grand Tunis"))
            }).ToListAsync();
        if (demo.Count < Places.Length * 4) return;
        if (demo.Select(u => u.Governorate).Where(g => g is not null).Distinct().Count() >= Places.Length) return;

        var cities = (await db.Cities.AsNoTracking().OrderBy(c => c.Id).ToListAsync()).ToLookup(c => c.Governorate);
        if (Places.Any(p => !cities[p.Governorate].Any())) return;

        var rng = new Random(2030);
        var moves = new List<object>();
        foreach (var group in demo.Where(u => !u.Stays).GroupBy(u => u.Artisan))
        {
            var users = group.ToList();
            var i = 0;
            foreach (var governorate in Share(users.Count))
            {
                var towns = cities[governorate].ToList();
                var main = towns.FirstOrDefault(c => c.Name == governorate);
                var city = main is not null && rng.Next(5) < 2 ? main : towns[rng.Next(towns.Count)];
                moves.Add(new { i = users[i++].Id, c = city.Id });
            }
        }

        db.Database.SetCommandTimeout(TimeSpan.FromMinutes(5));
        var json = JsonSerializer.Serialize(moves);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            SET XACT_ABORT ON;
            BEGIN TRANSACTION;
            SELECT Id, CityId INTO #moves FROM OPENJSON({json}) WITH (Id uniqueidentifier '$.i', CityId int '$.c');
            UPDATE u SET CityId = m.CityId FROM AspNetUsers u JOIN #moves m ON m.Id = u.Id;
            UPDATE p SET CityId = m.CityId FROM Posts p JOIN #moves m ON m.Id = p.AuthorId;
            UPDATE l SET CityId = m.CityId FROM Listings l JOIN #moves m ON m.Id = l.SellerId;
            DROP TABLE #moves;
            COMMIT;
            """);
        await db.ArtisanProfiles
            .Where(p => p.Bio == DemoSeeder.GrandTunisBio && p.User.Email!.EndsWith(Domain) && !GrandTunis.Contains(p.User.City!.Governorate))
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.Bio, "Disponible dans tout le gouvernorat pour vos chantiers."));
        await RefreshSignUpsAsync(db);
        Console.WriteLine($"[DemoTunisia] {moves.Count} comptes de démo répartis dans {Places.Length} gouvernorats.");
    }

    /// <summary>
    /// Des comptes créés il y a longtemps laissent la courbe des inscriptions vide : ceux qui n'ont encore rien publié sont
    /// décalés pour que les derniers se soient inscrits hier.
    /// </summary>
    private static async Task RefreshSignUpsAsync(AppDbContext db)
    {
        var demo = db.Users.Where(u => u.Email!.EndsWith(Domain));
        var gap = (int)(DateTime.UtcNow - await demo.MaxAsync(u => u.CreatedAt)).TotalDays - 1;
        if (gap < 3) return;
        await demo.Where(u => !db.Posts.Any(p => p.AuthorId == u.Id) && !db.Listings.Any(l => l.SellerId == u.Id)
                && !db.JobRequests.Any(j => j.ClientId == u.Id) && !db.Conversations.Any(c => c.ClientId == u.Id || c.ArtisanId == u.Id))
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.CreatedAt, u => u.CreatedAt.AddDays(gap)));
    }

    /// <summary>Un gouvernorat par personne : au moins une dans chacun, puis selon la population.</summary>
    private static List<string> Share(int count)
    {
        var people = Places.Sum(p => p.People);
        var list = Places.SelectMany(p => Enumerable.Repeat(p.Governorate, Math.Max(1, (int)Math.Round((double)count * p.People / people)))).ToList();
        while (list.Count > count) list.Remove(list.GroupBy(g => g).MaxBy(g => g.Count())!.Key);
        while (list.Count < count) list.Add(Places[list.Count % Places.Length].Governorate);
        return list;
    }

    /// <summary>Un an de demandes de travaux, dont une bonne moitié a reçu un devis. Rien si les comptes de démo en ont déjà.</summary>
    private static async Task AddJobsAsync(AppDbContext db)
    {
        if (await db.JobRequests.CountAsync(j => j.Client.Email!.EndsWith(Domain)) >= 20) return;

        // Un compte de démo qui a déjà un devis ou une conversation garde son histoire telle quelle.
        var clients = (await db.Users.AsNoTracking()
                .Where(u => u.Email!.EndsWith(Domain) && u.ArtisanProfile == null && u.City != null
                    && !db.Conversations.Any(c => c.ClientId == u.Id))
                .OrderBy(u => u.Id).Select(u => new { u.Id, CityId = u.CityId!.Value, u.City!.Governorate, u.CreatedAt }).ToListAsync())
            .ToLookup(u => u.Governorate);
        var artisans = (await db.ArtisanTrades.AsNoTracking()
                .Where(t => t.ArtisanProfile.User.Email!.EndsWith(Domain) && t.ArtisanProfile.User.City != null
                    && !db.Quotes.Any(q => q.ArtisanId == t.ArtisanProfileUserId))
                .OrderBy(t => t.ArtisanProfileUserId)
                .Select(t => new { Id = t.ArtisanProfileUserId, Trade = t.Trade.Name, t.ArtisanProfile.User.City!.Governorate }).ToListAsync())
            .ToLookup(a => (a.Trade, a.Governorate), a => a.Id);
        var trades = await db.Trades.AsNoTracking().ToDictionaryAsync(t => t.Name, t => t.Id);
        var places = Places.Where(p => clients[p.Governorate].Any()).ToList();
        var needs = Needs.Where(n => trades.ContainsKey(n.Trade)).ToList();
        if (places.Count < Places.Length || needs.Count == 0) return;

        db.ChangeTracker.AutoDetectChangesEnabled = true; // DemoSeeder le coupe pour aller plus vite
        var rng = new Random(2031);
        var now = DateTime.UtcNow;
        var count = Math.Clamp(clients.Sum(g => g.Count()) / 4, 90, 900);
        var talks = new Dictionary<(Guid, Guid), Conversation>();
        var issued = new Dictionary<(Guid, int), int>();
        var vat = VatRate.Create(19).Value;
        for (var i = 0; i < count; i++)
        {
            var place = Pick(places, p => p.People * p.Demand, rng);
            var need = Pick(needs, n => n.Share, rng);
            var (title, text, budget) = need.Jobs[rng.Next(need.Jobs.Length)];
            var age = 365 * Math.Pow(rng.NextDouble(), 1.15); // un peu plus de demandes chaque mois
            var at = now.AddDays(-age).AddMinutes(-rng.Next(30));
            // Un client déjà inscrit à cette date ; à défaut, le plus ancien du gouvernorat.
            var members = clients[place.Governorate].Where(c => c.CreatedAt < at).ToList();
            var client = members.Count > 0 ? members[rng.Next(members.Count)] : clients[place.Governorate].MinBy(c => c.CreatedAt)!;
            var job = JobRequest.Publish(client.Id, trades[need.Trade], client.CityId, title, text,
                rng.Next(4) == 0 ? null : budget, isUrgent: rng.Next(8) == 0, null, [], 0, at).Value;
            db.JobRequests.Add(job);

            var nearby = artisans[(need.Trade, place.Governorate)].ToList();
            var answerAt = at.AddHours(2 + rng.Next(40));
            if (nearby.Count > 0 && rng.Next(100) < 62 && answerAt < now)
            {
                var artisan = nearby[rng.Next(nearby.Count)];
                if (!talks.TryGetValue((client.Id, artisan), out var talk))
                {
                    talk = talks[(client.Id, artisan)] = Conversation.Open(client.Id, artisan, answerAt).Value;
                    db.Conversations.Add(talk);
                }
                var (card, message) = talk.AnswerJobRequest(job.Id, "Bonjour, je suis disponible cette semaine. Je vous envoie un devis.", answerAt);
                db.Messages.AddRange(card, message);
                job.RecordResponse(artisan, talk.Id, answerAt);

                var quoteAt = answerAt.AddHours(3 + rng.Next(48));
                if (quoteAt < now) AddQuote(db, talk, artisan, job, title, budget, quoteAt, now, vat, issued, rng);
            }
            if (job.Status == JobRequestStatus.Open && age > 40 && rng.Next(10) < 8) job.CloseBy(client.Id, at.AddDays(20 + rng.Next(15)));
        }

        await db.SaveChangesAsync(); // sans l'unité de travail : aucun événement, donc aucune notification
        db.ChangeTracker.Clear();
        var talkIds = talks.Values.Select(t => t.Id).ToList();
        var recent = now.AddDays(-3);
        await db.Messages.Where(m => talkIds.Contains(m.ConversationId) && m.SentAt < recent)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ReadAt, m => m.SentAt.AddHours(1)));
        Console.WriteLine($"[DemoTunisia] {count} demandes de travaux ajoutées, {issued.Values.Sum()} devis.");
    }

    private static void AddQuote(AppDbContext db, Conversation talk, Guid artisan, JobRequest job, string title, int budget,
        DateTime at, DateTime now, VatRate vat, Dictionary<(Guid, int), int> issued, Random rng)
    {
        var price = Math.Round(budget * (0.8m + rng.Next(40) / 100m) / 10) * 10;
        var supplies = Math.Round(price * 0.4m);
        var number = issued.GetValueOrDefault((artisan, at.Year));
        var quote = Quote.Create(talk, artisan, title,
            [new("Fournitures", 1, "forfait", supplies, 0), new("Main-d'œuvre", 1, "forfait", price - supplies, 0)],
            vat, 30, 30, null, job.Id, QuoteReference.Next(at.Year, number), at);
        if (quote.IsFailure) return;
        issued[(artisan, at.Year)] = number + 1;
        db.Quotes.Add(quote.Value);
        talk.RecordActivity(at);

        var answeredAt = at.AddHours(5 + rng.Next(90));
        if (answeredAt >= now) return;
        var roll = rng.Next(100);
        if (roll >= 85) return; // sans réponse
        if (roll >= 63)
        {
            quote.Value.Reject(talk.ClientId, answeredAt);
            return;
        }
        quote.Value.Accept(talk.ClientId, answeredAt);
        job.AssignTo(artisan);
        var doneAt = answeredAt.AddDays(4 + rng.Next(20));
        if (doneAt >= now) return;
        quote.Value.AdvanceTo(QuoteStatus.Completed, artisan, doneAt);
        job.Close(doneAt);
    }

    private static T Pick<T>(IReadOnlyList<T> items, Func<T, double> weight, Random rng)
    {
        var target = rng.NextDouble() * items.Sum(weight);
        foreach (var item in items)
            if ((target -= weight(item)) < 0) return item;
        return items[^1];
    }
}
