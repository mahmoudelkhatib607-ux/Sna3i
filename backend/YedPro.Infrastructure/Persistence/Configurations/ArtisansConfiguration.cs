using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

internal sealed class ArtisanProfileConfiguration : IEntityTypeConfiguration<ArtisanProfile>
{
    public void Configure(EntityTypeBuilder<ArtisanProfile> b)
    {
        b.HasKey(p => p.UserId);
        b.HasOne(p => p.User).WithOne(u => u.ArtisanProfile)
            .HasForeignKey<ArtisanProfile>(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class ArtisanTradeConfiguration : IEntityTypeConfiguration<ArtisanTrade>
{
    public void Configure(EntityTypeBuilder<ArtisanTrade> b)
    {
        b.HasKey(at => new { at.ArtisanProfileUserId, at.TradeId });
        b.HasOne(at => at.ArtisanProfile).WithMany(p => p.ArtisanTrades)
            .HasForeignKey(at => at.ArtisanProfileUserId)
            .OnDelete(DeleteBehavior.Cascade);
        b.HasOne(at => at.Trade).WithMany(t => t.ArtisanTrades)
            .HasForeignKey(at => at.TradeId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

/// <summary>Agenda : créneaux de disponibilité hebdomadaires.</summary>
internal sealed class AvailabilitySlotConfiguration : IEntityTypeConfiguration<AvailabilitySlot>
{
    public void Configure(EntityTypeBuilder<AvailabilitySlot> b)
    {
        b.HasIndex(a => new { a.ArtisanId, a.DayOfWeek });
        b.HasOne(a => a.Artisan).WithMany()
            .HasForeignKey(a => a.ArtisanId).OnDelete(DeleteBehavior.Cascade);
    }
}

/// <summary>Statistiques : une vue par visiteur, par jour et par profil.</summary>
internal sealed class ProfileViewConfiguration : IEntityTypeConfiguration<ProfileView>
{
    public void Configure(EntityTypeBuilder<ProfileView> b)
    {
        b.Property(v => v.VisitorKey).HasMaxLength(64);
        b.HasIndex(v => new { v.ArtisanId, v.Day, v.VisitorKey }).IsUnique();
    }
}

internal sealed class PortfolioItemConfiguration : IEntityTypeConfiguration<PortfolioItem>
{
    public void Configure(EntityTypeBuilder<PortfolioItem> b)
    {
        b.Property(p => p.Title).HasMaxLength(120);
        b.Property(p => p.Description).HasMaxLength(1000);
        b.HasIndex(p => new { p.ArtisanId, p.CreatedAt });
        b.HasOne(p => p.Artisan).WithMany()
            .HasForeignKey(p => p.ArtisanId).OnDelete(DeleteBehavior.Cascade);
    }
}
