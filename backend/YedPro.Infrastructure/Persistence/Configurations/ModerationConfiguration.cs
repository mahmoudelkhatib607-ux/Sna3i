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

internal sealed class AdminActionConfiguration : IEntityTypeConfiguration<AdminAction>
{
    public void Configure(EntityTypeBuilder<AdminAction> b)
    {
        b.Property(a => a.UserName).HasMaxLength(AdminAction.MaxNameLength);
        b.Property(a => a.Subject).HasMaxLength(AdminAction.MaxSubjectLength);
        b.Property(a => a.Reason).HasMaxLength(AdminAction.MaxReasonLength);
        b.HasIndex(a => a.CreatedAt);
        b.HasIndex(a => new { a.UserId, a.CreatedAt }); // sans clé étrangère : la ligne survit au compte concerné
        b.HasOne(a => a.Admin).WithMany()
            .HasForeignKey(a => a.AdminId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed class SuspensionConfiguration : IEntityTypeConfiguration<Suspension>
{
    public void Configure(EntityTypeBuilder<Suspension> b)
    {
        b.Property(s => s.Id).ValueGeneratedNever();
        b.Property(s => s.Reason).HasMaxLength(Suspension.MaxReasonLength);
        b.HasIndex(s => new { s.UserId, s.LiftedAt });
        b.HasOne(s => s.User).WithMany()
            .HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(s => s.SuspendedBy).WithMany()
            .HasForeignKey(s => s.SuspendedById).OnDelete(DeleteBehavior.NoAction);
    }
}
