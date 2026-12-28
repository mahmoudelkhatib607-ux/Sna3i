using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Sna3i.Api.Models;

namespace Sna3i.Api.Data;

public class AppDbContext : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<City> Cities => Set<City>();
    public DbSet<Trade> Trades => Set<Trade>();
    public DbSet<ArtisanProfile> ArtisanProfiles => Set<ArtisanProfile>();
    public DbSet<ArtisanTrade> ArtisanTrades => Set<ArtisanTrade>();
    public DbSet<Post> Posts => Set<Post>();
    public DbSet<PostPhoto> PostPhotos => Set<PostPhoto>();
    public DbSet<PostLike> PostLikes => Set<PostLike>();
    public DbSet<PostComment> PostComments => Set<PostComment>();
    public DbSet<Conversation> Conversations => Set<Conversation>();
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<Quote> Quotes => Set<Quote>();
    public DbSet<QuoteLine> QuoteLines => Set<QuoteLine>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<Follow> Follows => Set<Follow>();
    public DbSet<Story> Stories => Set<Story>();
    public DbSet<HiddenPost> HiddenPosts => Set<HiddenPost>();
    public DbSet<SavedPost> SavedPosts => Set<SavedPost>();
    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();
    public DbSet<Report> Reports => Set<Report>();
    public DbSet<JobRequest> JobRequests => Set<JobRequest>();
    public DbSet<JobRequestPhoto> JobRequestPhotos => Set<JobRequestPhoto>();
    public DbSet<JobRequestResponse> JobRequestResponses => Set<JobRequestResponse>();
    public DbSet<AvailabilitySlot> AvailabilitySlots => Set<AvailabilitySlot>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<ProfileView> ProfileViews => Set<ProfileView>();
    public DbSet<PortfolioItem> PortfolioItems => Set<PortfolioItem>();
    public DbSet<VerificationDocument> VerificationDocuments => Set<VerificationDocument>();
    public DbSet<WebPushSubscription> WebPushSubscriptions => Set<WebPushSubscription>();

    /// <summary>
    /// Toutes les dates sont enregistrées en UTC (DateTime.UtcNow). SQL Server ne garde pas
    /// cette information : sans ce réglage, les dates relues partaient sans « Z » dans le JSON
    /// et le navigateur les affichait comme des heures locales (1 h de retard en Tunisie).
    /// </summary>
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
    }

    private sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : v,
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private sealed class NullableUtcDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v.HasValue && v.Value.Kind == DateTimeKind.Local ? v.Value.ToUniversalTime() : v,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);

        b.Entity<Trade>().HasIndex(t => t.Slug).IsUnique();

        // Langue de l'interface (fr / ar / aeb) : textes des notifications produits par le serveur.
        b.Entity<ApplicationUser>().Property(u => u.Language).HasMaxLength(8).HasDefaultValue("fr");

        // Notifications push : un abonnement par appareil (adresse du service push unique).
        b.Entity<WebPushSubscription>(e =>
        {
            e.Property(s => s.Endpoint).HasMaxLength(800);
            e.Property(s => s.P256dh).HasMaxLength(200);
            e.Property(s => s.Auth).HasMaxLength(100);
            e.Property(s => s.UserAgent).HasMaxLength(300);
            e.HasIndex(s => s.Endpoint).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ArtisanProfile>().HasKey(p => p.UserId);
        b.Entity<ArtisanProfile>()
            .HasOne(p => p.User).WithOne(u => u.ArtisanProfile)
            .HasForeignKey<ArtisanProfile>(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        b.Entity<ArtisanTrade>()
            .HasKey(at => new { at.ArtisanProfileUserId, at.TradeId });
        b.Entity<ArtisanTrade>()
            .HasOne(at => at.ArtisanProfile).WithMany(p => p.ArtisanTrades)
            .HasForeignKey(at => at.ArtisanProfileUserId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Entity<ArtisanTrade>()
            .HasOne(at => at.Trade).WithMany(t => t.ArtisanTrades)
            .HasForeignKey(at => at.TradeId)
            .OnDelete(DeleteBehavior.Restrict);

        b.Entity<Post>().HasIndex(p => p.CreatedAt);
        b.Entity<Post>()
            .HasOne(p => p.Author).WithMany()
            .HasForeignKey(p => p.AuthorId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Entity<Post>()
            .HasOne(p => p.Trade).WithMany(t => t.Posts)
            .HasForeignKey(p => p.TradeId)
            .OnDelete(DeleteBehavior.Restrict);
        b.Entity<Post>()
            .HasOne(p => p.City).WithMany()
            .HasForeignKey(p => p.CityId)
            .OnDelete(DeleteBehavior.Restrict);

        b.Entity<Story>()
            .HasOne(s => s.Author).WithMany()
            .HasForeignKey(s => s.AuthorId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Entity<Story>().HasIndex(s => s.ExpiresAt);

        b.Entity<PostPhoto>()
            .HasOne(pp => pp.Post).WithMany(p => p.Photos)
            .HasForeignKey(pp => pp.PostId).OnDelete(DeleteBehavior.Cascade);

        b.Entity<PostLike>().HasKey(pl => new { pl.PostId, pl.UserId });
        b.Entity<PostLike>()
            .HasOne(pl => pl.Post).WithMany(p => p.Likes)
            .HasForeignKey(pl => pl.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<PostLike>()
            .HasOne(pl => pl.User).WithMany()
            .HasForeignKey(pl => pl.UserId).OnDelete(DeleteBehavior.Restrict);

        b.Entity<PostComment>()
            .HasOne(c => c.Post).WithMany(p => p.Comments)
            .HasForeignKey(c => c.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<PostComment>()
            .HasOne(c => c.User).WithMany()
            .HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Restrict);

        b.Entity<Conversation>()
            .HasIndex(c => new { c.ClientId, c.ArtisanId }).IsUnique();
        b.Entity<Conversation>()
            .HasOne(c => c.Client).WithMany()
            .HasForeignKey(c => c.ClientId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<Conversation>()
            .HasOne(c => c.Artisan).WithMany()
            .HasForeignKey(c => c.ArtisanId).OnDelete(DeleteBehavior.Restrict);

        b.Entity<Message>()
            .HasIndex(m => new { m.ConversationId, m.SentAt });
        b.Entity<Message>()
            .HasOne(m => m.Conversation).WithMany(c => c.Messages)
            .HasForeignKey(m => m.ConversationId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<Message>()
            .HasOne(m => m.Sender).WithMany()
            .HasForeignKey(m => m.SenderId).OnDelete(DeleteBehavior.Restrict);

        b.Entity<Quote>()
            .HasOne(q => q.Conversation).WithMany(c => c.Quotes)
            .HasForeignKey(q => q.ConversationId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<Quote>()
            .HasOne(q => q.Artisan).WithMany()
            .HasForeignKey(q => q.ArtisanId).OnDelete(DeleteBehavior.Restrict);

        b.Entity<QuoteLine>()
            .HasOne(ql => ql.Quote).WithMany(q => q.Lines)
            .HasForeignKey(ql => ql.QuoteId).OnDelete(DeleteBehavior.Cascade);

        b.Entity<Review>()
            .HasIndex(r => new { r.ArtisanId, r.ClientId }).IsUnique();
        b.Entity<Review>()
            .HasOne(r => r.Artisan).WithMany(p => p.Reviews)
            .HasForeignKey(r => r.ArtisanId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<Review>()
            .HasOne(r => r.Client).WithMany()
            .HasForeignKey(r => r.ClientId).OnDelete(DeleteBehavior.Restrict);

        b.Entity<Notification>()
            .HasIndex(n => new { n.UserId, n.IsRead });
        b.Entity<Notification>()
            .HasOne(n => n.User).WithMany()
            .HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);

        // ---------- Partage, masquage, enregistrements ----------
        b.Entity<Post>()
            .HasOne(p => p.SharedPost).WithMany()
            .HasForeignKey(p => p.SharedPostId).OnDelete(DeleteBehavior.NoAction);

        b.Entity<HiddenPost>().HasKey(h => new { h.UserId, h.PostId });
        b.Entity<HiddenPost>().HasOne(h => h.Post).WithMany()
            .HasForeignKey(h => h.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<HiddenPost>().HasOne(h => h.User).WithMany()
            .HasForeignKey(h => h.UserId).OnDelete(DeleteBehavior.NoAction);

        b.Entity<SavedPost>().HasKey(s => new { s.UserId, s.PostId });
        b.Entity<SavedPost>().HasOne(s => s.Post).WithMany()
            .HasForeignKey(s => s.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<SavedPost>().HasOne(s => s.User).WithMany()
            .HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.NoAction);

        // ---------- Modération ----------
        b.Entity<UserBlock>().HasKey(x => new { x.BlockerId, x.BlockedId });
        b.Entity<UserBlock>().HasOne(x => x.Blocker).WithMany()
            .HasForeignKey(x => x.BlockerId).OnDelete(DeleteBehavior.NoAction);
        b.Entity<UserBlock>().HasOne(x => x.Blocked).WithMany()
            .HasForeignKey(x => x.BlockedId).OnDelete(DeleteBehavior.NoAction);

        b.Entity<Report>().HasIndex(r => new { r.Status, r.CreatedAt });
        b.Entity<Report>().Property(r => r.Reason).HasMaxLength(80);
        b.Entity<Report>().Property(r => r.Details).HasMaxLength(1000);
        b.Entity<Report>().HasOne(r => r.Reporter).WithMany()
            .HasForeignKey(r => r.ReporterId).OnDelete(DeleteBehavior.NoAction);

        // ---------- Devis complets ----------
        b.Entity<Quote>().Property(q => q.VatRate).HasPrecision(5, 2);
        b.Entity<Quote>().Property(q => q.Reference).HasMaxLength(20);
        b.Entity<Quote>().Property(q => q.Notes).HasMaxLength(2000);
        b.Entity<QuoteLine>().Property(l => l.Quantity).HasPrecision(12, 2);
        b.Entity<QuoteLine>().Property(l => l.UnitPrice).HasPrecision(18, 2);
        b.Entity<QuoteLine>().Property(l => l.Unit).HasMaxLength(20);

        // ---------- Demandes de travaux ----------
        b.Entity<JobRequest>().HasIndex(j => new { j.Status, j.TradeId, j.CreatedAt });
        b.Entity<JobRequest>().Property(j => j.Title).HasMaxLength(120);
        b.Entity<JobRequest>().Property(j => j.Description).HasMaxLength(3000);
        b.Entity<JobRequest>().Property(j => j.Budget).HasPrecision(18, 2);
        b.Entity<JobRequest>().HasOne(j => j.Client).WithMany()
            .HasForeignKey(j => j.ClientId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<JobRequest>().HasOne(j => j.Trade).WithMany()
            .HasForeignKey(j => j.TradeId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<JobRequest>().HasOne(j => j.City).WithMany()
            .HasForeignKey(j => j.CityId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<JobRequestPhoto>().HasOne(p => p.JobRequest).WithMany(j => j.Photos)
            .HasForeignKey(p => p.JobRequestId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<JobRequestResponse>().HasKey(r => new { r.JobRequestId, r.ArtisanId });
        b.Entity<JobRequestResponse>().HasOne(r => r.JobRequest).WithMany(j => j.Responses)
            .HasForeignKey(r => r.JobRequestId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<JobRequestResponse>().HasOne(r => r.Artisan).WithMany()
            .HasForeignKey(r => r.ArtisanId).OnDelete(DeleteBehavior.NoAction);

        // ---------- Agenda ----------
        b.Entity<AvailabilitySlot>().HasIndex(a => new { a.ArtisanId, a.DayOfWeek });
        b.Entity<AvailabilitySlot>().HasOne(a => a.Artisan).WithMany()
            .HasForeignKey(a => a.ArtisanId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<Appointment>().Property(a => a.Note).HasMaxLength(1000);
        b.Entity<Appointment>().Property(a => a.Address).HasMaxLength(300);
        b.Entity<Appointment>().HasIndex(a => new { a.Status, a.StartAt });
        // Un créneau ne peut être pris qu'une fois (demandes en attente et confirmées).
        b.Entity<Appointment>().HasIndex(a => new { a.ArtisanId, a.StartAt }).IsUnique()
            .HasFilter("[Status] IN (0, 1)");
        b.Entity<Appointment>().HasOne(a => a.Artisan).WithMany()
            .HasForeignKey(a => a.ArtisanId).OnDelete(DeleteBehavior.NoAction);
        b.Entity<Appointment>().HasOne(a => a.Client).WithMany()
            .HasForeignKey(a => a.ClientId).OnDelete(DeleteBehavior.NoAction);

        // ---------- Statistiques, portfolio, vérification ----------
        b.Entity<ProfileView>().Property(v => v.VisitorKey).HasMaxLength(64);
        b.Entity<ProfileView>().HasIndex(v => new { v.ArtisanId, v.Day, v.VisitorKey }).IsUnique();
        b.Entity<PortfolioItem>().Property(p => p.Title).HasMaxLength(120);
        b.Entity<PortfolioItem>().Property(p => p.Description).HasMaxLength(1000);
        b.Entity<PortfolioItem>().HasIndex(p => new { p.ArtisanId, p.CreatedAt });
        b.Entity<PortfolioItem>().HasOne(p => p.Artisan).WithMany()
            .HasForeignKey(p => p.ArtisanId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<VerificationDocument>().Property(d => d.StoredName).HasMaxLength(80);
        b.Entity<VerificationDocument>().Property(d => d.OriginalName).HasMaxLength(200);
        b.Entity<VerificationDocument>().Property(d => d.ContentType).HasMaxLength(80);
        b.Entity<VerificationDocument>().Property(d => d.ReviewNote).HasMaxLength(500);
        b.Entity<VerificationDocument>().HasIndex(d => new { d.UserId, d.Type });
        b.Entity<VerificationDocument>().HasOne(d => d.User).WithMany()
            .HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);

        b.Entity<Follow>().HasKey(f => new { f.FollowerId, f.ArtisanId });
        b.Entity<Follow>()
            .HasOne(f => f.Follower).WithMany()
            .HasForeignKey(f => f.FollowerId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<Follow>()
            .HasOne(f => f.Artisan).WithMany()
            .HasForeignKey(f => f.ArtisanId).OnDelete(DeleteBehavior.Restrict);
    }
}
