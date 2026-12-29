using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class MentionsTests
{
    private static readonly Guid Rania = Guid.Parse("11111111-2222-4333-8444-555555555555");
    private static readonly Guid Karim = Guid.Parse("66666666-7777-4888-9999-aaaaaaaaaaaa");

    private static string Token(string name, Guid id) => $"@[{name}]({id})";

    [Fact]
    public void Les_mentions_sont_lues_dans_l_ordre_sans_doublon()
    {
        var text = $"Merci {Token("Rania Mejri", Rania)} et {Token("Karim", Karim)}, encore {Token("Rania Mejri", Rania)} !";

        Assert.Equal([Rania, Karim], Mentions.Parse(text));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Aucune mention ici, ni @Rania")]
    [InlineData("@[Nom](pas-un-guid-pas-un-guid-pas-un-guid-xx)")]
    public void Sans_jeton_valide_aucune_mention(string? text)
    {
        Assert.Empty(Mentions.Parse(text));
    }

    [Fact]
    public void L_auteur_n_est_pas_prevenu_et_dix_personnes_au_plus()
    {
        var author = Guid.NewGuid();
        var others = Enumerable.Range(0, 12).Select(_ => Guid.NewGuid()).ToList();
        var text = Token("Moi", author) + " " + string.Join(" ", others.Select(id => Token("X", id)));

        var toNotify = Mentions.ToNotify(text, author);

        Assert.Equal(others.Take(Mentions.MaxNotified), toNotify);
    }

    [Fact]
    public void Le_texte_lisible_remplace_les_jetons_par_le_nom()
    {
        Assert.Equal("Superbe chantier @Artisan Contrat", Mentions.ToPlainText($"Superbe chantier {Token("Artisan Contrat", Rania)}"));
        Assert.Equal("", Mentions.ToPlainText(null));
    }

    [Fact]
    public void L_extrait_est_coupe_a_90_caracteres()
    {
        var shortText = $"Bravo {Token("Rania", Rania)}";
        Assert.Equal("Bravo @Rania", Mentions.Excerpt(shortText));

        var longText = new string('a', 100);
        Assert.Equal(new string('a', Mentions.ExcerptLength) + "…", Mentions.Excerpt(longText));
        Assert.Equal(new string('a', 90), Mentions.Excerpt(new string('a', 90)));
    }
}
