using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

/// <summary>Agrégat Devis : lignes accessibles par le champ privé, taux de TVA stocké en pourcentage.</summary>
internal sealed class QuoteConfiguration : IEntityTypeConfiguration<Quote>
{
    public void Configure(EntityTypeBuilder<Quote> b)
    {
        b.HasOne(q => q.Conversation).WithMany(c => c.Quotes)
            .HasForeignKey(q => q.ConversationId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(q => q.Artisan).WithMany()
            .HasForeignKey(q => q.ArtisanId).OnDelete(DeleteBehavior.Restrict);

        b.Property(q => q.Total).HasPrecision(18, 2);
        b.Property(q => q.VatRate)
            .HasConversion(rate => rate.Percent, percent => VatRate.FromPersisted(percent))
            .HasPrecision(5, 2);
        b.Property(q => q.Reference).HasMaxLength(20);
        b.Property(q => q.Notes).HasMaxLength(2000);

        b.Navigation(q => q.Lines).HasField("_lines").UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class QuoteLineConfiguration : IEntityTypeConfiguration<QuoteLine>
{
    public void Configure(EntityTypeBuilder<QuoteLine> b)
    {
        b.HasOne(l => l.Quote).WithMany(q => q.Lines)
            .HasForeignKey(l => l.QuoteId).OnDelete(DeleteBehavior.Cascade);
        b.Property(l => l.Quantity).HasPrecision(12, 2);
        b.Property(l => l.Amount).HasPrecision(18, 2);
        b.Property(l => l.UnitPrice).HasPrecision(18, 2);
        b.Property(l => l.Unit).HasMaxLength(20);
    }
}
