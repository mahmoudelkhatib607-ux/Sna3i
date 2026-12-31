using YedPro.Domain.Artisans;
using YedPro.Domain.Catalog;
using YedPro.Domain.Marketplace;

namespace YedPro.Domain.Tests.Catalog;

public class CatalogTests
{
    [Fact]
    public void Un_metier_se_renomme_et_se_masque()
    {
        var trade = new Trade();
        Assert.True(trade.Describe(" Vitrier ", " بلّار ", "vitrier", archived: true).IsSuccess);
        Assert.Equal(("Vitrier", "بلّار", "vitrier", true), (trade.Name, trade.NameAr, trade.Slug, trade.IsArchived));
    }

    [Fact]
    public void Un_nom_trop_court_trop_long_ou_sans_adresse_est_refuse()
    {
        Assert.Equal(CatalogErrors.NameRequired, new Trade().Describe("ab", null, "ab", false).Error);
        Assert.Equal(CatalogErrors.NameRequired, new Trade().Describe("بلار", null, "", false).Error);
        Assert.Equal(CatalogErrors.NameTooLong, new Trade().Describe(new string('x', 61), null, "x", false).Error);
    }

    [Fact]
    public void Une_categorie_inconnue_du_dessin_prend_la_boite() =>
        Assert.Equal("box", ListingCategory.Create(12, "Jardin", null, "<script>").Value.Icon);

    [Fact]
    public void Un_artisan_est_mis_en_avant_7_30_ou_90_jours()
    {
        var now = new DateTime(2026, 12, 31, 10, 0, 0, DateTimeKind.Utc);
        var artisan = new ArtisanProfile();
        Assert.Equal(ArtisanErrors.UnknownFeatureDuration, artisan.Feature(8, now).Error);
        Assert.True(artisan.Feature(30, now).IsSuccess);
        Assert.Equal(now.AddDays(30), artisan.FeaturedUntil);
        artisan.StopFeaturing();
        Assert.Null(artisan.FeaturedUntil);
    }
}
