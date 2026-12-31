using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

internal sealed class ListingConfiguration : IEntityTypeConfiguration<Listing>
{
    public void Configure(EntityTypeBuilder<Listing> b)
    {
        b.HasIndex(l => new { l.Status, l.CreatedAt });
        b.HasIndex(l => new { l.SellerId, l.CreatedAt });
        b.Property(l => l.CategoryId).HasColumnName("Category"); // sans clé étrangère : un rayon utilisé ne se supprime pas (cas d'utilisation)
        b.HasIndex(l => l.CategoryId);
        b.Property(l => l.Title).HasMaxLength(Listing.TitleMaxLength);
        b.Property(l => l.Description).HasMaxLength(Listing.DescriptionMaxLength);
        b.Property(l => l.WithdrawalReason).HasMaxLength(Listing.WithdrawalReasonMaxLength);
        b.Property(l => l.Price).HasPrecision(18, 2);
        b.Property(l => l.PreviousPrice).HasPrecision(18, 2);
        b.HasOne(l => l.Seller).WithMany()
            .HasForeignKey(l => l.SellerId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(l => l.City).WithMany()
            .HasForeignKey(l => l.CityId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class SavedListingConfiguration : IEntityTypeConfiguration<SavedListing>
{
    public void Configure(EntityTypeBuilder<SavedListing> b)
    {
        b.HasKey(s => new { s.UserId, s.ListingId });
        b.HasOne(s => s.Listing).WithMany()
            .HasForeignKey(s => s.ListingId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(s => s.User).WithMany()
            .HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.NoAction);
    }
}
