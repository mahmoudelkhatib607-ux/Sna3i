using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

internal sealed class ReviewConfiguration : IEntityTypeConfiguration<Review>
{
    public void Configure(EntityTypeBuilder<Review> b)
    {
        b.HasIndex(r => new { r.ArtisanId, r.ClientId }).IsUnique();
        b.HasOne(r => r.Artisan).WithMany(p => p.Reviews)
            .HasForeignKey(r => r.ArtisanId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(r => r.Client).WithMany()
            .HasForeignKey(r => r.ClientId).OnDelete(DeleteBehavior.Restrict);
    }
}
