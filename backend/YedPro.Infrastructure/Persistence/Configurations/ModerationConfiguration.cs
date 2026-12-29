using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

internal sealed class ReportConfiguration : IEntityTypeConfiguration<Report>
{
    public void Configure(EntityTypeBuilder<Report> b)
    {
        b.HasIndex(r => new { r.Status, r.CreatedAt });
        b.Property(r => r.Reason).HasMaxLength(80);
        b.Property(r => r.Details).HasMaxLength(1000);
        b.HasOne(r => r.Reporter).WithMany()
            .HasForeignKey(r => r.ReporterId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed class VerificationDocumentConfiguration : IEntityTypeConfiguration<VerificationDocument>
{
    public void Configure(EntityTypeBuilder<VerificationDocument> b)
    {
        b.Property(d => d.StoredName).HasMaxLength(80);
        b.Property(d => d.OriginalName).HasMaxLength(200);
        b.Property(d => d.ContentType).HasMaxLength(80);
        b.Property(d => d.ReviewNote).HasMaxLength(500);
        b.HasIndex(d => new { d.UserId, d.Type });
        b.HasOne(d => d.User).WithMany()
            .HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
