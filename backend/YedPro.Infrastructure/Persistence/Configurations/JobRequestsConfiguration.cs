using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

/// <summary>Agrégat Demande de travaux : photos et réponses des artisans accessibles par leurs champs privés.</summary>
internal sealed class JobRequestConfiguration : IEntityTypeConfiguration<JobRequest>
{
    public void Configure(EntityTypeBuilder<JobRequest> b)
    {
        b.HasIndex(j => new { j.Status, j.TradeId, j.CreatedAt });
        b.Property(j => j.Title).HasMaxLength(120);
        b.Property(j => j.Description).HasMaxLength(3000);
        b.Property(j => j.Budget).HasPrecision(18, 2);
        b.HasOne(j => j.Client).WithMany()
            .HasForeignKey(j => j.ClientId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(j => j.Trade).WithMany()
            .HasForeignKey(j => j.TradeId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(j => j.City).WithMany()
            .HasForeignKey(j => j.CityId).OnDelete(DeleteBehavior.Restrict);

        b.Navigation(j => j.Photos).HasField("_photos").UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(j => j.Responses).HasField("_responses").UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class JobRequestPhotoConfiguration : IEntityTypeConfiguration<JobRequestPhoto>
{
    public void Configure(EntityTypeBuilder<JobRequestPhoto> b) =>
        b.HasOne(p => p.JobRequest).WithMany(j => j.Photos)
            .HasForeignKey(p => p.JobRequestId).OnDelete(DeleteBehavior.Cascade);
}

internal sealed class JobRequestResponseConfiguration : IEntityTypeConfiguration<JobRequestResponse>
{
    public void Configure(EntityTypeBuilder<JobRequestResponse> b)
    {
        b.HasKey(r => new { r.JobRequestId, r.ArtisanId });
        b.HasOne(r => r.JobRequest).WithMany(j => j.Responses)
            .HasForeignKey(r => r.JobRequestId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(r => r.Artisan).WithMany()
            .HasForeignKey(r => r.ArtisanId).OnDelete(DeleteBehavior.NoAction);
    }
}
