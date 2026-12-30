using YedPro.Domain.Artisans;

namespace YedPro.Domain.Tests.Artisans;

public class PortfolioItemTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid Artisan = Guid.NewGuid();
    private const string Before = "https://localhost:7100/uploads/2026/12/avant.png";
    private const string After = "https://localhost:7100/uploads/2026/12/apres.png";

    private static Result<PortfolioItem> Create(string title = "Salle de bain", string? description = null,
        string before = Before, string after = After, int existing = 0) =>
        PortfolioItem.Create(Artisan, title, description, before, after, existing, Now);

    [Fact]
    public void L_artisan_ajoute_une_realisation()
    {
        var item = Create("  Salle de bain rénovée  ", "  Tuyauterie refaite.  ").Value;

        Assert.NotEqual(Guid.Empty, item.Id);
        Assert.Equal(Artisan, item.ArtisanId);
        Assert.Equal("Salle de bain rénovée", item.Title);
        Assert.Equal("Tuyauterie refaite.", item.Description);
        Assert.Equal(Before, item.BeforeUrl);
        Assert.Equal(After, item.AfterUrl);
        Assert.Equal(Now, item.CreatedAt);
    }

    [Fact]
    public void Le_jeu_de_demo_utilise_les_photos_du_site_mais_pas_un_artisan()
    {
        const string before = "https://site.test/demo/peintre/avant-1.jpg", after = "https://site.test/demo/peintre/apres-1.jpg";
        var item = PortfolioItem.ForDemo(Artisan, "Façade", null, before, after, Now);

        Assert.Equal((before, after), (item.BeforeUrl, item.AfterUrl));
        Assert.Empty(item.MoreBefore);
        Assert.Empty(item.MoreAfter);
        Assert.False(PortfolioItem.IsUploadUrl(before));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Une_description_vide_est_absente(string? description)
    {
        Assert.Null(Create(description: description).Value.Description);
    }

    [Theory]
    [InlineData("https://exemple.test/x.png")]
    [InlineData("/uploads/2026/12/x.png")]
    [InlineData("ftp://localhost/uploads/x.png")]
    [InlineData("https://localhost/Uploads/x.png")]
    [InlineData("pas une adresse")]
    [InlineData("")]
    public void Les_photos_doivent_venir_de_nos_televersements(string url)
    {
        Assert.Equal(ArtisanErrors.InvalidPortfolioPhotos, Create(before: url).Error);
        Assert.Equal(ArtisanErrors.InvalidPortfolioPhotos, Create(after: url).Error);
    }

    [Fact]
    public void Http_et_https_sont_acceptes()
    {
        Assert.True(Create(before: "http://192.168.1.10:5000/uploads/a.png").IsSuccess);
    }

    [Fact]
    public void Soixante_realisations_au_plus()
    {
        Assert.True(Create(existing: PortfolioItem.MaxPerArtisan - 1).IsSuccess);
        Assert.Equal(ArtisanErrors.PortfolioFull, Create(existing: PortfolioItem.MaxPerArtisan).Error);
        Assert.Equal("Maximum 60 réalisations.", ArtisanErrors.PortfolioFull.Message);
    }

    [Fact]
    public void Les_photos_sont_verifiees_avant_le_nombre_de_realisations()
    {
        Assert.Equal(ArtisanErrors.InvalidPortfolioPhotos, Create(before: "https://exemple.test/x.png", existing: 99).Error);
    }

    [Fact]
    public void Plusieurs_photos_et_videos_de_chaque_cote()
    {
        var item = PortfolioItem.Create(Artisan, "Cuisine", null, Before, After, 0, Now,
            ["https://localhost:7100/uploads/2026/12/avant2.mp4"], [Before, After]).Value;

        Assert.Equal(Before, item.BeforeUrl);
        Assert.Equal(["https://localhost:7100/uploads/2026/12/avant2.mp4"], item.MoreBefore);
        Assert.Equal([Before, After], item.MoreAfter);
        Assert.Empty(Create().Value.MoreBefore);
    }

    [Fact]
    public void Dix_medias_au_plus_de_chaque_cote()
    {
        Result<PortfolioItem> With(int before, int after) => PortfolioItem.Create(Artisan, "Cuisine", null, Before, After, 0, Now,
            Enumerable.Repeat(Before, before).ToList(), Enumerable.Repeat(After, after).ToList());

        Assert.True(With(PortfolioItem.MaxPerSide - 1, PortfolioItem.MaxPerSide - 1).IsSuccess);
        Assert.Equal(ArtisanErrors.TooManyPortfolioMedia, With(PortfolioItem.MaxPerSide, 0).Error);
        Assert.Equal(ArtisanErrors.TooManyPortfolioMedia, With(0, PortfolioItem.MaxPerSide).Error);
    }

    [Fact]
    public void Les_medias_en_plus_viennent_aussi_de_nos_televersements()
    {
        Assert.Equal(ArtisanErrors.InvalidPortfolioPhotos,
            PortfolioItem.Create(Artisan, "Cuisine", null, Before, After, 0, Now, moreAfter: ["https://exemple.test/x.mp4"]).Error);
    }

    [Fact]
    public void Seul_l_auteur_possede_la_realisation()
    {
        var item = Create().Value;

        Assert.True(item.IsOwnedBy(Artisan));
        Assert.False(item.IsOwnedBy(Guid.NewGuid()));
    }
}
