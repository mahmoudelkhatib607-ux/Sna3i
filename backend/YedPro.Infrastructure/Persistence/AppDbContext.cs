using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace YedPro.Infrastructure.Persistence;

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
    public DbSet<PostHashtag> PostHashtags => Set<PostHashtag>();
    public DbSet<Conversation> Conversations => Set<Conversation>();
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<Quote> Quotes => Set<Quote>();
    public DbSet<QuoteLine> QuoteLines => Set<QuoteLine>();
    public DbSet<QuoteRevision> QuoteRevisions => Set<QuoteRevision>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<Follow> Follows => Set<Follow>();
    public DbSet<Story> Stories => Set<Story>();
    public DbSet<HiddenPost> HiddenPosts => Set<HiddenPost>();
    public DbSet<SavedPost> SavedPosts => Set<SavedPost>();
    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();
    public DbSet<Report> Reports => Set<Report>();
    public DbSet<Suspension> Suspensions => Set<Suspension>();
    public DbSet<AdminAction> AdminActions => Set<AdminAction>();
    public DbSet<Broadcast> Broadcasts => Set<Broadcast>();
    public DbSet<BannedWord> BannedWords => Set<BannedWord>();
    public DbSet<SupportRequest> SupportRequests => Set<SupportRequest>();
    public DbSet<JobRequest> JobRequests => Set<JobRequest>();
    public DbSet<JobRequestPhoto> JobRequestPhotos => Set<JobRequestPhoto>();
    public DbSet<JobRequestResponse> JobRequestResponses => Set<JobRequestResponse>();
    public DbSet<Listing> Listings => Set<Listing>();
    public DbSet<ListingCategory> ListingCategories => Set<ListingCategory>();
    public DbSet<SavedListing> SavedListings => Set<SavedListing>();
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

    /// <summary>
    /// Le mapping de chaque entité est dans Persistence/Configurations (un fichier par contexte métier).
    /// </summary>
    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);
        b.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
