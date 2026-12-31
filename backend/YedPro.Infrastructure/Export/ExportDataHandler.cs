using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation;
using YedPro.Application.Moderation.Commands;
using YedPro.Infrastructure.Persistence.Queries.Moderation;

namespace YedPro.Infrastructure.Export;

internal sealed class ExportDataHandler(AppDbContext db, IAdminJournal journal, TimeProvider clock) : ICommandHandler<ExportDataCommand, ExportFile>
{
    /// <summary>Au-delà, un tableur n'est plus utilisable.</summary>
    private const int MaxRows = 50_000;

    public async Task<Result<ExportFile>> Handle(ExportDataCommand cmd, CancellationToken ct)
    {
        var (name, content) = cmd.Kind switch
        {
            ExportKind.Users => ("utilisateurs", await UsersAsync(cmd, ct)),
            ExportKind.Quotes => ("devis", await QuotesAsync(ct)),
            ExportKind.Listings => ("annonces", await ListingsAsync(ct)),
            _ => ("", [])
        };
        if (name.Length == 0) return Error.NotFound();
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.DataExported, null, name, null, ct);
        return new ExportFile($"yedpro-{name}-{TunisTime.ToLocal(clock.GetUtcNow().UtcDateTime):yyyy-MM-dd}.xlsx", content);
    }

    private async Task<byte[]> UsersAsync(ExportDataCommand cmd, CancellationToken ct)
    {
        var suspended = await db.Users.Where(ApplicationUser.SuspendedAt(clock.GetUtcNow())).Select(u => u.Id).ToListAsync(ct);
        var off = suspended.ToHashSet();
        var rows = await AdminUserFilter.Apply(db, cmd.Filter, clock.GetUtcNow()).OrderByDescending(u => u.CreatedAt).ThenBy(u => u.Id).Take(MaxRows)
            .Select(u => new
            {
                u.Id, u.FullName, u.Email, u.PhoneNumber, City = u.City != null ? u.City.Name : null, Governorate = u.City != null ? u.City.Governorate : null,
                IsArtisan = u.ArtisanProfile != null, Verified = u.ArtisanProfile != null && u.ArtisanProfile.IsVerified,
                Rating = u.ArtisanProfile != null ? u.ArtisanProfile.AverageRating : 0, Reviews = u.ArtisanProfile != null ? u.ArtisanProfile.ReviewsCount : 0,
                Posts = db.Posts.Count(p => p.AuthorId == u.Id), Listings = db.Listings.Count(l => l.SellerId == u.Id), u.CreatedAt, u.LastSeenAt
            }).ToListAsync(ct);
        var trades = (await db.ArtisanTrades.AsNoTracking().Select(t => new { t.ArtisanProfileUserId, t.Trade.Name }).ToListAsync(ct))
            .ToLookup(t => t.ArtisanProfileUserId, t => t.Name);
        return XlsxFile.Create("Utilisateurs",
            [("Nom", 28), ("E-mail", 32), ("Téléphone", 16), ("Type", 10), ("Métiers", 26), ("Ville", 18), ("Gouvernorat", 16), ("Vérifié", 9), ("Note", 7),
                ("Avis", 7), ("Publications", 12), ("Annonces", 10), ("Suspendu", 10), ("Inscrit le", 17), ("Vu le", 17)],
            rows.Select(u => new object?[]
            {
                u.FullName, u.Email, u.PhoneNumber, u.IsArtisan ? "Artisan" : "Client", string.Join(", ", trades[u.Id].Order()), u.City, u.Governorate,
                u.Verified, u.Reviews > 0 ? Math.Round(u.Rating, 1) : null, u.Reviews, u.Posts, u.Listings, off.Contains(u.Id), u.CreatedAt, u.LastSeenAt
            }));
    }

    private async Task<byte[]> QuotesAsync(CancellationToken ct)
    {
        var rows = await db.Quotes.AsNoTracking().OrderByDescending(q => q.CreatedAt).Take(MaxRows)
            .Select(q => new { q.Reference, q.Title, Artisan = q.Artisan.FullName, Client = q.Conversation.Client.FullName, q.Total, q.Status, q.CreatedAt, q.RespondedAt })
            .ToListAsync(ct);
        return XlsxFile.Create("Devis",
            [("Numéro", 14), ("Travaux", 40), ("Artisan", 26), ("Client", 26), ("Total (DT)", 13), ("État", 16), ("Envoyé le", 17), ("Réponse le", 17)],
            rows.Select(q => new object?[] { q.Reference, q.Title, q.Artisan, q.Client, q.Total, StatusOf(q.Status), q.CreatedAt, q.RespondedAt }));
    }

    private async Task<byte[]> ListingsAsync(CancellationToken ct)
    {
        var categories = await db.ListingCategories.ToDictionaryAsync(c => c.Id, c => c.Name, ct);
        var rows = await db.Listings.AsNoTracking().OrderByDescending(l => l.CreatedAt).Take(MaxRows)
            .Select(l => new { l.Title, l.Price, l.CategoryId, Seller = l.Seller.FullName, City = l.City.Name, l.City.Governorate, l.Status, l.WithdrawnAt, l.CreatedAt })
            .ToListAsync(ct);
        return XlsxFile.Create("Annonces",
            [("Titre", 42), ("Prix (DT)", 13), ("Catégorie", 28), ("Vendeur", 26), ("Ville", 18), ("Gouvernorat", 16), ("État", 12), ("Publiée le", 17)],
            rows.Select(l => new object?[]
            {
                l.Title, l.Price, categories.GetValueOrDefault(l.CategoryId), l.Seller, l.City, l.Governorate,
                l.WithdrawnAt is not null ? "Retirée" : l.Status switch { ListingStatus.Sold => "Vendue", ListingStatus.Reserved => "Réservée", _ => "En ligne" }, l.CreatedAt
            }));
    }

    private static string StatusOf(QuoteStatus status) => status switch
    {
        QuoteStatus.Pending => "En attente",
        QuoteStatus.Accepted => "Accepté",
        QuoteStatus.InProgress => "Travaux en cours",
        QuoteStatus.Completed => "Terminé",
        QuoteStatus.Cancelled => "Annulé",
        _ => "Refusé"
    };
}
