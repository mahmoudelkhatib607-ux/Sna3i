using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

/// <summary>Langue de l'interface (fr / ar / aeb) : textes des notifications produits par le serveur.</summary>
internal sealed class ApplicationUserConfiguration : IEntityTypeConfiguration<ApplicationUser>
{
    public void Configure(EntityTypeBuilder<ApplicationUser> b) =>
        b.Property(u => u.Language).HasMaxLength(8).HasDefaultValue("fr");
}

internal sealed class TradeConfiguration : IEntityTypeConfiguration<Trade>
{
    public void Configure(EntityTypeBuilder<Trade> b)
    {
        b.HasIndex(t => t.Slug).IsUnique();
        b.Property(t => t.NameAr).HasMaxLength(Trade.NameMaxLength);
    }
}
