using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class HashtagsTests
{
    private static string[] Tags(string? text) => Hashtags.Parse(text).Select(h => h.Tag).ToArray();

    [Fact]
    public void Les_hashtags_sont_releves_dans_l_ordre_avec_leur_forme_ecrite()
    {
        var found = Hashtags.Parse("Chantier fini ! #SalleDeBain #zellige, (#Nabeul_2026)");

        Assert.Equal(["salledebain", "zellige", "nabeul_2026"], found.Select(h => h.Tag));
        Assert.Equal(["SalleDeBain", "zellige", "Nabeul_2026"], found.Select(h => h.Label));
    }

    [Fact]
    public void Majuscules_et_accents_ne_font_pas_deux_hashtags()
    {
        var hashtag = Assert.Single(Hashtags.Parse("#Rénovation #renovation #RÉNOVATION"));

        Assert.Equal("renovation", hashtag.Tag);
        Assert.Equal("Rénovation", hashtag.Label);
    }

    [Fact]
    public void L_arabe_est_accepte_et_ses_voyelles_ignorees()
    {
        Assert.Equal(["زليج", "دهان_البيت"], Tags("#زليج #دهان_البيت"));
        Assert.Equal(Hashtags.Normalize("زليج"), Hashtags.Normalize("زَلِيج"));
        Assert.Equal(Hashtags.Normalize("ابواب"), Hashtags.Normalize("أبواب"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Appartement #3 au 2e étage")]
    [InlineData("Un # tout seul, ou ##double")]
    [InlineData("https://exemple.tn/#contact et https://exemple.tn/page#tarifs")]
    [InlineData("mot#colle &#eacute;")]
    [InlineData("Emoji #️⃣")]
    public void Ce_qui_n_est_pas_un_hashtag_est_ignore(string? text) => Assert.Empty(Hashtags.Parse(text));

    [Fact]
    public void Une_mention_ne_cree_pas_de_hashtag() =>
        Assert.Equal(["peinture"], Tags($"Merci @[Rania Mejri]({Guid.NewGuid()}) #peinture"));

    [Fact]
    public void La_longueur_et_le_nombre_sont_limites()
    {
        Assert.Empty(Hashtags.Parse("#" + new string('a', Hashtags.MaxLength + 1)));
        Assert.Single(Hashtags.Parse("#" + new string('a', Hashtags.MaxLength)));
        var many = string.Join(' ', Enumerable.Range(0, Hashtags.MaxPerPost + 5).Select(i => $"#tag{i}"));
        Assert.Equal(Hashtags.MaxPerPost, Hashtags.Parse(many).Count);
    }

    [Theory]
    [InlineData("#Cuisine", "cuisine")]
    [InlineData(" cuisine ", "cuisine")]
    [InlineData("deux mots", null)]
    [InlineData("2026", null)]
    [InlineData("#", null)]
    [InlineData(null, null)]
    public void Un_hashtag_demande_est_normalise(string? value, string? expected) =>
        Assert.Equal(expected, Hashtags.Normalize(value));

    [Fact]
    public void Une_publication_et_un_partage_retiennent_leurs_hashtags()
    {
        var post = PostBuilder.Published(description: "Pose terminée #zellige");
        var share = post.ShareAs(Guid.NewGuid(), "À voir #inspiration", PostBuilder.Now).Value;

        Assert.Equal("zellige", Assert.Single(post.Hashtags).Tag);
        var shared = Assert.Single(share.Hashtags);
        Assert.Equal("inspiration", shared.Tag);
        Assert.Equal(share.Id, shared.PostId);
    }
}
