using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class FeedOrderTests
{
    private static readonly Guid Ali = Guid.NewGuid(), Sami = Guid.NewGuid(), Nour = Guid.NewGuid();

    private static FeedCandidate Post(Guid author, FeedProximity proximity) => new(Guid.NewGuid(), author, proximity);

    private static IEnumerable<Guid> Ids(params FeedCandidate[] posts) => posts.Select(p => p.PostId);

    [Fact]
    public void Les_publications_les_plus_proches_passent_d_abord()
    {
        var elsewhere = Post(Guid.NewGuid(), FeedProximity.Elsewhere);
        var governorate = Post(Ali, FeedProximity.Governorate);
        var city = Post(Sami, FeedProximity.City);
        var followed = Post(Nour, FeedProximity.Followed);

        Assert.Equal(Ids(followed, city, governorate, elsewhere), FeedOrder.Arrange([elsewhere, governorate, city, followed]));
    }

    [Fact]
    public void A_proximite_egale_l_ordre_recu_est_garde()
    {
        var newest = Post(Ali, FeedProximity.City);
        var older = Post(Sami, FeedProximity.City);

        Assert.Equal(Ids(newest, older), FeedOrder.Arrange([newest, older]));
    }

    [Fact]
    public void Un_auteur_tres_actif_alterne_avec_les_autres()
    {
        var a1 = Post(Ali, FeedProximity.Followed);
        var a2 = Post(Ali, FeedProximity.Followed);
        var a3 = Post(Ali, FeedProximity.Followed);
        var s = Post(Sami, FeedProximity.City);
        var n = Post(Nour, FeedProximity.Elsewhere);

        Assert.Equal(Ids(a1, s, a2, n, a3), FeedOrder.Arrange([a1, a2, a3, s, n]));
    }

    [Fact]
    public void Un_auteur_seul_garde_toutes_ses_publications()
    {
        var a1 = Post(Ali, FeedProximity.City);
        var a2 = Post(Ali, FeedProximity.City);

        Assert.Equal(Ids(a1, a2), FeedOrder.Arrange([a1, a2]));
        Assert.Empty(FeedOrder.Arrange([]));
    }
}
