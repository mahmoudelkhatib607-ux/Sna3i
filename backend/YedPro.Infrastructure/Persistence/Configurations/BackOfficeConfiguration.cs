using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

internal sealed class ListingCategoryConfiguration : IEntityTypeConfiguration<ListingCategory>
{
    public void Configure(EntityTypeBuilder<ListingCategory> b)
    {
        b.ToTable("ListingCategories");
        b.Property(c => c.Id).ValueGeneratedNever();
        b.Property(c => c.Name).HasMaxLength(Trade.NameMaxLength);
        b.Property(c => c.NameAr).HasMaxLength(Trade.NameMaxLength);
        b.Property(c => c.Icon).HasMaxLength(ListingCategory.IconMaxLength);
        b.HasIndex(c => c.Name).IsUnique();
    }
}

internal sealed class BannedWordConfiguration : IEntityTypeConfiguration<BannedWord>
{
    public void Configure(EntityTypeBuilder<BannedWord> b)
    {
        b.ToTable("BannedWords");
        b.Property(w => w.Text).HasMaxLength(BannedWord.MaxLength);
        b.Property(w => w.Plain).HasMaxLength(BannedWord.MaxLength);
        b.HasIndex(w => w.Plain).IsUnique();
    }
}

internal sealed class BroadcastConfiguration : IEntityTypeConfiguration<Broadcast>
{
    public void Configure(EntityTypeBuilder<Broadcast> b)
    {
        b.ToTable("Broadcasts");
        b.Ignore(x => x.Audience);
        b.Property(x => x.Title).HasMaxLength(Broadcast.TitleMaxLength);
        b.Property(x => x.TitleAr).HasMaxLength(Broadcast.TitleMaxLength);
        b.Property(x => x.Body).HasMaxLength(Broadcast.BodyMaxLength);
        b.Property(x => x.BodyAr).HasMaxLength(Broadcast.BodyMaxLength);
        b.Property(x => x.Role).HasMaxLength(20);
        b.Property(x => x.Governorate).HasMaxLength(100);
        b.HasIndex(x => x.CreatedAt);
        b.HasOne(x => x.Admin).WithMany().HasForeignKey(x => x.AdminId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne(x => x.Trade).WithMany().HasForeignKey(x => x.TradeId).OnDelete(DeleteBehavior.SetNull);
    }
}

internal sealed class SupportRequestConfiguration : IEntityTypeConfiguration<SupportRequest>
{
    public void Configure(EntityTypeBuilder<SupportRequest> b)
    {
        b.ToTable("SupportRequests");
        b.Property(r => r.ContactName).HasMaxLength(SupportRequest.NameMaxLength);
        b.Property(r => r.ContactEmail).HasMaxLength(SupportRequest.EmailMaxLength);
        b.HasIndex(r => new { r.Status, r.UpdatedAt });
        b.HasIndex(r => new { r.UserId, r.UpdatedAt });
        b.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        b.HasMany(r => r.Messages).WithOne().HasForeignKey(m => m.RequestId).OnDelete(DeleteBehavior.Cascade);
        b.Navigation(r => r.Messages).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class SupportMessageConfiguration : IEntityTypeConfiguration<SupportMessage>
{
    public void Configure(EntityTypeBuilder<SupportMessage> b)
    {
        b.ToTable("SupportMessages");
        b.Property(m => m.Id).ValueGeneratedNever(); // ajouté à une demande déjà suivie : c'est une création
        b.Property(m => m.Body).HasMaxLength(SupportRequest.MessageMaxLength);
        b.HasOne(m => m.Author).WithMany().HasForeignKey(m => m.AuthorId).OnDelete(DeleteBehavior.NoAction);
    }
}
