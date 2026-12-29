using System.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Seed;

/// <summary>
/// Génère en masse des comptes de test (artisans + clients) tunisiens.
/// Lancé via l'argument de ligne de commande : dotnet run -- seeddemo [nombre].
/// Performant : un seul hash de mot de passe réutilisé + insertions par lots.
/// Tous les comptes partagent le mot de passe "Test#2026".
/// </summary>
public static class DemoSeeder
{
    public const string DemoDomain = "demo.yedpro.tn";
    public const string DemoPassword = "Test#2026";
    private static readonly string[] BigCities = ["Tunis", "Ariana", "Ben Arous", "La Manouba", "La Marsa", "Le Bardo", "Sousse", "Sfax", "Nabeul"];

    private static readonly string[] FirstNames =
    {
        "Mohamed", "Ahmed", "Ali", "Youssef", "Mehdi", "Amine", "Bilel", "Hassen", "Khaled", "Nizar",
        "Oussama", "Rami", "Sami", "Skander", "Wassim", "Zied", "Aymen", "Hamza", "Firas", "Marwen",
        "Fatma", "Mariem", "Nour", "Ines", "Sarra", "Rania", "Emna", "Hiba", "Asma", "Yasmine",
        "Salma", "Dorra", "Amel", "Leila", "Sana", "Olfa", "Rim", "Syrine", "Maha", "Chaima"
    };

    private static readonly string[] LastNames =
    {
        "Ben Ali", "Trabelsi", "Gharbi", "Jlassi", "Chaabane", "Bouazizi", "Ben Salah", "Mejri", "Ayari",
        "Khelifi", "Hamdi", "Jebali", "Sassi", "Belhadj", "Ben Youssef", "Dridi", "Ferchichi", "Guesmi",
        "Hammami", "Karray", "Louati", "Maaloul", "Nasri", "Oueslati", "Rekik", "Saidi", "Tounsi",
        "Zouari", "Abidi", "Baccouche", "Cherif", "Daoud", "Fekih", "Ghannouchi", "Haddad", "Jaziri"
    };

    private static readonly string[] Bios =
    {
        "Artisan passionné avec un vrai souci du détail et du travail bien fait.",
        "Plus de dix ans d'expérience au service des particuliers et des entreprises.",
        "Devis gratuit, interventions rapides et travail garanti.",
        "Spécialiste des rénovations et des finitions soignées.",
        "Disponible sur tout le Grand Tunis pour vos chantiers.",
        "Qualité, ponctualité et prix justes : ma réputation en dépend.",
        "J'accompagne mes clients de la conception à la réalisation.",
        "Savoir-faire traditionnel tunisien et matériaux de qualité."
    };

    private static readonly string[] PostTexts =
    {
        "Chantier terminé cette semaine, très content du résultat ! 👌 #chantier",
        "Petite rénovation de salle de bain à Tunis. #rénovation #salledebain",
        "Installation réalisée dans les délais. Merci au client pour sa confiance.",
        "Avant / après : la différence parle d'elle-même. #avantapres #rénovation",
        "Nouveau projet livré aujourd'hui. Qualité garantie !",
        "Finitions soignées pour cette cuisine sur mesure. #cuisine #surmesure",
        "Intervention rapide ce matin, problème résolu. #dépannage",
        "Fier du travail accompli sur ce chantier."
    };

    /// <summary>Vidéos d'exemple, livrées avec le front (frontend/src/pwa/demo) : aucun autre site n'est nécessaire.</summary>
    public static string[] SampleVideos(IConfiguration config)
    {
        var site = (config["App:FrontendUrl"] ?? "http://localhost:4200").TrimEnd('/');
        return [site + "/demo/video-1.mp4", site + "/demo/video-2.mp4"];
    }

    private static readonly string[] Backgrounds = { "bg1", "bg2", "bg3", "bg4", "bg5", "bg6" };

    private static string Img(int seed) => $"https://picsum.photos/seed/yedpro{seed}/800/600";

    public static async Task SeedAsync(IServiceProvider services, int count)
    {
        using var scope = services.CreateScope();
        var sp = scope.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var hasher = sp.GetRequiredService<IPasswordHasher<ApplicationUser>>();

        // Déjà seedé ? On évite les doublons (index unique sur le nom d'utilisateur).
        var existing = await db.Users.CountAsync(u => u.Email!.EndsWith("@" + DemoDomain));
        if (existing > 0)
        {
            Console.WriteLine($"[DemoSeeder] {existing} comptes démo déjà présents — rien à faire.");
            return;
        }

        var artisanRoleId = await db.Roles.Where(r => r.Name == Roles.Artisan).Select(r => r.Id).FirstAsync();
        var clientRoleId = await db.Roles.Where(r => r.Name == Roles.Client).Select(r => r.Id).FirstAsync();
        var cityIds = await db.Cities.OrderBy(c => c.Id).Select(c => c.Id).ToListAsync();
        // Deux comptes sur trois dans les grandes villes : une recherche à Tunis ou à Sfax donne de vrais résultats.
        var bigCityIds = await db.Cities.Where(c => BigCities.Contains(c.Name)).OrderBy(c => c.Id).Select(c => c.Id).ToListAsync();
        var tradeIds = await db.Trades.Select(t => t.Id).ToListAsync();
        if (cityIds.Count == 0 || tradeIds.Count == 0)
        {
            Console.WriteLine("[DemoSeeder] Villes/métiers manquants — lancez d'abord le démarrage normal.");
            return;
        }

        // Base en ligne : un mot de passe qui n'est pas dans le README (réglage Demo:Password).
        var password = sp.GetRequiredService<IConfiguration>()["Demo:Password"];
        if (string.IsNullOrWhiteSpace(password)) password = DemoPassword;

        // Hash calculé UNE fois (test uniquement) : évite 10 000 PBKDF2.
        var passwordHash = hasher.HashPassword(new ApplicationUser(), password);

        var videos = SampleVideos(sp.GetRequiredService<IConfiguration>());
        var rng = new Random(2026);
        // ~60% artisans, 40% clients.
        var artisanCount = (int)(count * 0.6);

        db.ChangeTracker.AutoDetectChangesEnabled = false;
        const int batch = 2000;

        var users = new List<ApplicationUser>(batch);
        var userRoles = new List<IdentityUserRole<Guid>>(batch * 2);
        var profiles = new List<ArtisanProfile>(batch);
        var artisanTrades = new List<ArtisanTrade>(batch * 2);
        var posts = new List<Post>(batch * 3);
        var stories = new List<Story>(batch);

        var sw = System.Diagnostics.Stopwatch.StartNew();

        for (var i = 0; i < count; i++)
        {
            var first = FirstNames[rng.Next(FirstNames.Length)];
            var last = LastNames[rng.Next(LastNames.Length)];
            var isArtisan = i < artisanCount;

            var id = Guid.NewGuid();
            var email = $"{(isArtisan ? "artisan" : "client")}{i}@{DemoDomain}";
            var upper = email.ToUpperInvariant();
            var pool = bigCityIds.Count > 0 && rng.Next(3) > 0 ? bigCityIds : cityIds;
            var cityId = pool[rng.Next(pool.Count)];

            users.Add(new ApplicationUser
            {
                Id = id,
                UserName = email,
                NormalizedUserName = upper,
                Email = email,
                NormalizedEmail = upper,
                EmailConfirmed = true,
                PasswordHash = passwordHash,
                SecurityStamp = Guid.NewGuid().ToString("N"),
                ConcurrencyStamp = Guid.NewGuid().ToString(),
                PhoneNumber = $"+2169{rng.Next(1000000, 9999999)}",
                FullName = $"{first} {last}",
                CityId = cityId,
                CreatedAt = DateTime.UtcNow.AddDays(-rng.Next(0, 365))
            });

            // Un artisan est aussi client (il peut suivre / discuter).
            userRoles.Add(new IdentityUserRole<Guid> { UserId = id, RoleId = clientRoleId });
            if (isArtisan)
            {
                userRoles.Add(new IdentityUserRole<Guid> { UserId = id, RoleId = artisanRoleId });

                var reviews = rng.Next(0, 60);
                profiles.Add(new ArtisanProfile
                {
                    UserId = id,
                    Bio = Bios[rng.Next(Bios.Length)],
                    YearsExperience = rng.Next(1, 30),
                    Availability = rng.Next(0, 4) == 0 ? Availability.Busy : Availability.Available,
                    IsVerified = rng.Next(0, 3) == 0,
                    VerifiedAt = null,
                    ReviewsCount = reviews,
                    AverageRating = reviews == 0 ? 0 : Math.Round(3 + rng.NextDouble() * 2, 1)
                });

                // 1 à 3 métiers distincts.
                var nbTrades = rng.Next(1, 4);
                var chosen = new HashSet<int>();
                while (chosen.Count < nbTrades) chosen.Add(tradeIds[rng.Next(tradeIds.Count)]);
                foreach (var tid in chosen)
                    artisanTrades.Add(new ArtisanTrade { ArtisanProfileUserId = id, TradeId = tid });

                var tradeForPosts = chosen.First();

                // 0 à 4 publications par artisan (images, vidéos, ou texte sur fond coloré).
                var nbPosts = rng.Next(0, 5);
                for (var pi = 0; pi < nbPosts; pi++)
                {
                    var post = new Post
                    {
                        Id = Guid.NewGuid(),
                        AuthorId = id,
                        TradeId = tradeForPosts,
                        CityId = cityId,
                        Description = PostTexts[rng.Next(PostTexts.Length)],
                        CreatedAt = DateTime.UtcNow.AddDays(-rng.Next(0, 120)).AddMinutes(-rng.Next(0, 1440)),
                        LikesCount = rng.Next(0, 250),
                        CommentsCount = rng.Next(0, 40)
                    };

                    var roll = rng.Next(0, 10);
                    if (roll == 0)
                    {
                        // Publication texte sur fond coloré (pas de média).
                        post.Background = Backgrounds[rng.Next(Backgrounds.Length)];
                    }
                    else
                    {
                        var nbImg = 1 + rng.Next(0, 4); // 1 à 4 images
                        var order = 0;
                        for (var k = 0; k < nbImg; k++)
                            post.Photos.Add(new PostPhoto { Url = Img(i * 37 + pi * 7 + k), SortOrder = order++ });
                        // ~1 chance sur 4 d'ajouter une vidéo.
                        if (rng.Next(0, 4) == 0)
                            post.Photos.Add(new PostPhoto { Url = videos[rng.Next(videos.Length)], SortOrder = order++ });
                    }
                    post.IndexHashtags();
                    posts.Add(post);
                }

                // ~1 artisan sur 40 a une story active (24h).
                if (rng.Next(0, 40) == 0)
                {
                    stories.Add(new Story
                    {
                        Id = Guid.NewGuid(),
                        AuthorId = id,
                        MediaUrl = Img(90000 + i),
                        Caption = rng.Next(0, 2) == 0 ? PostTexts[rng.Next(PostTexts.Length)] : null,
                        CreatedAt = DateTime.UtcNow.AddHours(-rng.Next(0, 20)),
                        ExpiresAt = DateTime.UtcNow.AddHours(rng.Next(2, 24))
                    });
                }
            }

            if (users.Count >= batch)
                await FlushAsync(db, users, userRoles, profiles, artisanTrades, posts, stories, i + 1, count, sw);
        }

        if (users.Count > 0)
            await FlushAsync(db, users, userRoles, profiles, artisanTrades, posts, stories, count, count, sw);

        Console.WriteLine($"[DemoSeeder] Terminé : {count} comptes créés en {sw.Elapsed.TotalSeconds:0.0}s " +
                          $"(mot de passe commun : {(password == DemoPassword ? DemoPassword : "celui de Demo:Password")}).");

        // Les notes et compteurs tirés ci-dessus ne sont que des cibles : on crée les avis,
        // réactions et commentaires correspondants.
        await BackfillReviewsAsync(db);
        await BackfillPostActivityAsync(db);
    }

    // Commentaires de visiteurs sur les publications, et réponses de l'auteur.
    private static readonly string[] CommentTexts =
    {
        "Super travail ! 👏",
        "Très beau résultat, bravo.",
        "C'est très propre, félicitations.",
        "Magnifique finition !",
        "Du beau travail, comme toujours.",
        "Très pro 👍",
        "J'adore le résultat !",
        "Bravo, ça change tout !",
        "Combien pour un travail similaire ?",
        "Je vous envoie un message pour un devis.",
        "Vous êtes disponible la semaine prochaine ?",
        "Vous intervenez aussi le week-end ?",
        "Quels matériaux avez-vous utilisés ?",
        "Merci pour le travail réalisé chez nous, je recommande."
    };

    private static readonly string[] AuthorReplies =
    {
        "Merci beaucoup ! 🙏",
        "Merci ! N'hésitez pas à m'envoyer un message pour un devis.",
        "Avec plaisir, contactez-moi en message privé.",
        "Merci pour votre confiance !"
    };

    /// <summary>
    /// Même principe que les avis, pour les publications : crée les réactions et commentaires
    /// annoncés par les compteurs (comptes démo tirés au hasard, jamais l'auteur pour une réaction),
    /// puis recalcule les compteurs à partir des lignes réelles. Sans effet s'il n'y a plus d'écart.
    /// Plus d'un million de lignes : insertion en masse (SqlBulkCopy) plutôt que par EF.
    /// </summary>
    public static async Task BackfillPostActivityAsync(AppDbContext db)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        db.Database.SetCommandTimeout(TimeSpan.FromMinutes(5));

        var posts = await db.Posts
            .Select(p => new
            {
                p.Id, p.AuthorId, p.CreatedAt, p.LikesCount, p.CommentsCount,
                Likes = p.Likes.Count(),
                Comments = p.Comments.Count()
            })
            .Where(p => p.LikesCount > p.Likes || p.CommentsCount > p.Comments)
            .ToListAsync();

        var userIds = await db.Users
            .Where(u => u.Email!.EndsWith("@" + DemoDomain))
            .Select(u => u.Id)
            .ToListAsync();

        if (posts.Count > 0 && userIds.Count > 1)
        {
            // Une seule réaction par utilisateur et par publication (clé PostId + UserId).
            var existingLikers = (await db.PostLikes.Select(l => new { l.PostId, l.UserId }).ToListAsync())
                .ToLookup(l => l.PostId, l => l.UserId);

            var likes = new DataTable();
            likes.Columns.Add("PostId", typeof(Guid));
            likes.Columns.Add("UserId", typeof(Guid));
            likes.Columns.Add("CreatedAt", typeof(DateTime));
            likes.Columns.Add("Reaction", typeof(int));
            var comments = new DataTable();
            comments.Columns.Add("Id", typeof(Guid));
            comments.Columns.Add("PostId", typeof(Guid));
            comments.Columns.Add("UserId", typeof(Guid));
            comments.Columns.Add("ParentId", typeof(Guid));
            comments.Columns.Add("Body", typeof(string));
            comments.Columns.Add("CreatedAt", typeof(DateTime));

            var rng = new Random(2028);
            var now = DateTime.UtcNow;
            long likeRows = 0, commentRows = 0;

            await db.Database.OpenConnectionAsync();
            try
            {
                var conn = (SqlConnection)db.Database.GetDbConnection();
                foreach (var p in posts)
                {
                    // Date aléatoire entre la publication (+1 min) et maintenant.
                    var span = Math.Max(0, (now - p.CreatedAt).TotalSeconds - 60);
                    DateTime After() => p.CreatedAt.AddSeconds(60 + rng.NextDouble() * span);

                    var missingLikes = Math.Min(p.LikesCount - p.Likes, userIds.Count - 1 - p.Likes);
                    if (missingLikes > 0)
                    {
                        var used = new HashSet<Guid>(existingLikers[p.Id]) { p.AuthorId };
                        for (var tries = missingLikes * 20; missingLikes > 0 && tries > 0; tries--)
                        {
                            var userId = userIds[rng.Next(userIds.Count)];
                            if (!used.Add(userId)) continue;
                            likes.Rows.Add(p.Id, userId, After(), (int)RandomReaction(rng));
                            missingLikes--;
                        }
                    }

                    var missingComments = p.CommentsCount - p.Comments;
                    if (missingComments > 0)
                    {
                        // Dates triées : l'auteur ne répond jamais avant le premier commentaire.
                        var dates = Enumerable.Range(0, missingComments).Select(_ => After()).Order().ToList();
                        var lastComment = Guid.Empty;
                        for (var k = 0; k < dates.Count; k++)
                        {
                            var isReply = k > 0 && rng.NextDouble() < 0.12;
                            Guid userId;
                            do userId = userIds[rng.Next(userIds.Count)]; while (!isReply && userId == p.AuthorId);
                            var commentId = Guid.NewGuid();
                            comments.Rows.Add(commentId, p.Id,
                                isReply ? p.AuthorId : userId,
                                isReply ? lastComment : DBNull.Value,
                                isReply ? AuthorReplies[rng.Next(AuthorReplies.Length)] : CommentTexts[rng.Next(CommentTexts.Length)],
                                dates[k]);
                            if (!isReply) lastComment = commentId;
                        }
                    }

                    if (likes.Rows.Count >= 100_000)
                    {
                        likeRows += await BulkInsertAsync(conn, "PostLikes", likes);
                        Console.WriteLine($"[DemoSeeder] {likeRows} réactions, {commentRows} commentaires… ({sw.Elapsed.TotalSeconds:0.0}s)");
                    }
                    if (comments.Rows.Count >= 50_000) commentRows += await BulkInsertAsync(conn, "PostComments", comments);
                }
                if (likes.Rows.Count > 0) likeRows += await BulkInsertAsync(conn, "PostLikes", likes);
                if (comments.Rows.Count > 0) commentRows += await BulkInsertAsync(conn, "PostComments", comments);
            }
            finally
            {
                await db.Database.CloseConnectionAsync();
            }
            Console.WriteLine($"[DemoSeeder] {likeRows} réactions et {commentRows} commentaires créés sur {posts.Count} publications.");
        }

        var updated = await db.Database.ExecuteSqlRawAsync("""
            UPDATE p
            SET LikesCount = (SELECT COUNT(*) FROM PostLikes l WHERE l.PostId = p.Id),
                CommentsCount = (SELECT COUNT(*) FROM PostComments c WHERE c.PostId = p.Id),
                SharesCount = (SELECT COUNT(*) FROM Posts s WHERE s.SharedPostId = p.Id)
            FROM Posts p
            """);
        Console.WriteLine($"[DemoSeeder] Compteurs recalculés sur {updated} publications ({sw.Elapsed.TotalSeconds:0.0}s).");
    }

    private static async Task<int> BulkInsertAsync(SqlConnection conn, string table, DataTable rows)
    {
        // CheckConstraints : les clés étrangères restent vérifiées (et donc « approuvées » par SQL Server).
        using var bulk = new SqlBulkCopy(conn, SqlBulkCopyOptions.CheckConstraints, null)
        {
            DestinationTableName = table,
            BatchSize = 20_000,
            BulkCopyTimeout = 0
        };
        foreach (DataColumn c in rows.Columns) bulk.ColumnMappings.Add(c.ColumnName, c.ColumnName);
        await bulk.WriteToServerAsync(rows);
        var n = rows.Rows.Count;
        rows.Clear();
        return n;
    }

    /// <summary>Réaction tirée au hasard, « J'aime » largement en tête.</summary>
    private static ReactionType RandomReaction(Random rng) => rng.Next(100) switch
    {
        < 62 => ReactionType.Like,
        < 82 => ReactionType.Love,
        < 92 => ReactionType.Bravo,
        < 97 => ReactionType.Wow,
        < 99 => ReactionType.Haha,
        _ => ReactionType.Sad
    };

    // Commentaires d'avis par note (index 0 = 1★ … 4 = 5★), formulés sans genre.
    private static readonly string[][] ReviewComments =
    {
        new[]
        {
            "Très déçu, le travail n'a pas été terminé.",
            "Aucune nouvelle après le premier rendez-vous.",
            "Travail bâclé, j'ai dû faire appel à quelqu'un d'autre."
        },
        new[]
        {
            "Travail moyen, les délais n'ont pas été respectés.",
            "Finitions décevantes pour le prix demandé.",
            "Communication difficile, résultat juste passable."
        },
        new[]
        {
            "Bon travail dans l'ensemble, un peu de retard au démarrage.",
            "Résultat correct, quelques finitions à reprendre.",
            "Prestation correcte, mais il a fallu relancer plusieurs fois."
        },
        new[]
        {
            "Sérieux et compétent, je recommande.",
            "Travail propre et bonne communication.",
            "Prix correct et travail bien fait.",
            "Bon travail, juste un petit retard sur la fin du chantier."
        },
        new[]
        {
            "Travail impeccable, je recommande vivement.",
            "Très professionnel, ponctuel et soigneux.",
            "Excellent travail, rapide et propre. Merci !",
            "Je referai appel à ses services sans hésiter.",
            "Résultat parfait, au-delà de mes attentes.",
            "Très bon rapport qualité-prix, travail soigné."
        }
    };

    /// <summary>
    /// Met les avis en accord avec les notes affichées : pour chaque artisan dont le nombre
    /// d'avis annoncé dépasse les avis réellement visibles, crée les avis manquants (clients de
    /// démo tirés au hasard, notes autour de la moyenne annoncée), puis recalcule note et nombre
    /// d'avis à partir des avis réels. Sans effet s'il n'y a plus d'écart.
    /// Lancé à la fin de <see cref="SeedAsync"/>, ou seul : dotnet run -- seedactivity.
    /// </summary>
    public static async Task BackfillReviewsAsync(AppDbContext db)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        db.ChangeTracker.AutoDetectChangesEnabled = false;

        var targets = await db.ArtisanProfiles
            .Select(p => new
            {
                p.UserId,
                p.ReviewsCount,
                p.AverageRating,
                Visible = db.Reviews.Count(r => r.ArtisanId == p.UserId && !r.IsHidden)
            })
            .Where(p => p.ReviewsCount > p.Visible)
            .ToListAsync();

        var clientIds = await db.Users
            .Where(u => u.Email!.StartsWith("client") && u.Email.EndsWith("@" + DemoDomain))
            .Select(u => u.Id)
            .ToListAsync();

        if (targets.Count > 0 && clientIds.Count > 0)
        {
            // Un client ne peut laisser qu'un avis par artisan (index unique).
            var taken = (await db.Reviews.Select(r => new { r.ArtisanId, r.ClientId }).ToListAsync())
                .Select(r => (r.ArtisanId, r.ClientId))
                .ToHashSet();

            var rng = new Random(2027);
            var pending = new List<Review>(5000);
            var created = 0;

            foreach (var t in targets)
            {
                var missing = Math.Min(t.ReviewsCount - t.Visible, clientIds.Count);
                var avg = t.AverageRating > 0 ? t.AverageRating : 4.0;
                var maxTries = missing * 20; // garde-fou contre les tirages en double
                for (var tries = 0; missing > 0 && tries < maxTries; tries++)
                {
                    var clientId = clientIds[rng.Next(clientIds.Count)];
                    if (clientId == t.UserId || !taken.Add((t.UserId, clientId))) continue;

                    var rating = RatingAround(avg, rng);
                    var comments = ReviewComments[rating - 1];
                    pending.Add(new Review
                    {
                        ArtisanId = t.UserId,
                        ClientId = clientId,
                        Rating = rating,
                        Comment = rng.NextDouble() < 0.7 ? comments[rng.Next(comments.Length)] : null,
                        // Dans l'appli, tout avis suit un devis accepté : la démo affiche donc des avis vérifiés.
                        IsVerified = true,
                        CreatedAt = DateTime.UtcNow.AddDays(-rng.Next(1, 365)).AddMinutes(-rng.Next(0, 1440))
                    });
                    missing--;

                    if (pending.Count >= 5000)
                    {
                        created += await FlushReviewsAsync(db, pending);
                        Console.WriteLine($"[DemoSeeder] {created} avis créés… ({sw.Elapsed.TotalSeconds:0.0}s)");
                    }
                }
            }
            if (pending.Count > 0) created += await FlushReviewsAsync(db, pending);
            Console.WriteLine($"[DemoSeeder] {created} avis créés pour {targets.Count} artisans.");
        }

        var updated = await ReviewStats.RecomputeAllAsync(db);
        Console.WriteLine($"[DemoSeeder] Notes recalculées sur {updated} profils ({sw.Elapsed.TotalSeconds:0.0}s).");
    }

    private static async Task<int> FlushReviewsAsync(AppDbContext db, List<Review> pending)
    {
        db.Reviews.AddRange(pending);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var n = pending.Count;
        pending.Clear();
        return n;
    }

    /// <summary>Note entière 1..5 dont l'espérance vaut à peu près <paramref name="avg"/>.</summary>
    private static int RatingAround(double avg, Random rng)
    {
        var low = (int)Math.Floor(avg);
        var rating = low + (rng.NextDouble() < avg - low ? 1 : 0);
        // Un peu de dispersion pour ne pas avoir que deux notes différentes.
        if (rng.NextDouble() < 0.12) rating += rng.Next(0, 2) == 0 ? -1 : 1;
        return Math.Clamp(rating, 1, 5);
    }

    private static async Task FlushAsync(
        AppDbContext db,
        List<ApplicationUser> users, List<IdentityUserRole<Guid>> userRoles,
        List<ArtisanProfile> profiles, List<ArtisanTrade> artisanTrades,
        List<Post> posts, List<Story> stories,
        int done, int total, System.Diagnostics.Stopwatch sw)
    {
        // Ordre d'insertion respecté par EF (users → roles/profils/trades/posts/stories).
        db.Users.AddRange(users);
        db.Set<IdentityUserRole<Guid>>().AddRange(userRoles);
        db.ArtisanProfiles.AddRange(profiles);
        db.ArtisanTrades.AddRange(artisanTrades);
        db.Posts.AddRange(posts);          // PostPhoto insérés en cascade via Post.Photos
        db.Stories.AddRange(stories);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        users.Clear(); userRoles.Clear(); profiles.Clear(); artisanTrades.Clear();
        posts.Clear(); stories.Clear();
        Console.WriteLine($"[DemoSeeder] {done}/{total} comptes… ({sw.Elapsed.TotalSeconds:0.0}s)");
    }
}
