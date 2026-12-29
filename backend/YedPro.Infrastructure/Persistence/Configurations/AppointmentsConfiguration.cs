using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

/// <summary>Agrégat Rendez-vous (les horaires hebdomadaires sont configurés avec les artisans).</summary>
internal sealed class AppointmentConfiguration : IEntityTypeConfiguration<Appointment>
{
    public void Configure(EntityTypeBuilder<Appointment> b)
    {
        b.Property(a => a.Note).HasMaxLength(1000);
        b.Property(a => a.Address).HasMaxLength(300);
        b.HasIndex(a => new { a.Status, a.StartAt });
        // Un créneau ne peut être pris qu'une fois (demandes en attente et confirmées).
        b.HasIndex(a => new { a.ArtisanId, a.StartAt }).IsUnique()
            .HasFilter("[Status] IN (0, 1)");
        b.HasOne(a => a.Artisan).WithMany()
            .HasForeignKey(a => a.ArtisanId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne(a => a.Client).WithMany()
            .HasForeignKey(a => a.ClientId).OnDelete(DeleteBehavior.NoAction);
    }
}
