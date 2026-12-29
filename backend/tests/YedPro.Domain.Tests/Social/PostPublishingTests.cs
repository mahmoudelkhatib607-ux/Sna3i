using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class PostPublishingTests
{
    [Fact]
    public void Une_publication_garde_ses_medias_dans_l_ordre_et_annonce_sa_creation()
    {
        var author = Guid.NewGuid();

        var post = Post.Publish(author, "Cuisine terminée", 5, 1, "bg1", ["a.png", "b.png"], PostBuilder.Now);

        Assert.Equal(author, post.AuthorId);
        Assert.Equal("Cuisine terminée", post.Description);
        Assert.Equal("bg1", post.Background);
        Assert.Equal(PostBuilder.Now, post.CreatedAt);
        Assert.Equal(["a.png", "b.png"], post.Photos.OrderBy(p => p.SortOrder).Select(p => p.Url));
        Assert.Equal([0, 1], post.Photos.Select(p => p.SortOrder));
        Assert.All(post.Photos, p => Assert.Equal(post.Id, p.PostId));
        var published = Assert.IsType<PostPublished>(Assert.Single(post.GetDomainEvents()));
        Assert.Equal(post.Id, published.PostId);
        Assert.Equal("Cuisine terminée", published.Description);
    }

    [Fact]
    public void Une_publication_sans_media_n_a_pas_de_photo()
    {
        Assert.Empty(PostBuilder.Published(photos: null).Photos);
        Assert.Empty(PostBuilder.Published(photos: []).Photos);
    }

    [Fact]
    public void Un_partage_reprend_le_metier_et_la_ville_et_compte_sur_l_original()
    {
        var original = PostBuilder.Published();
        var sharer = Guid.NewGuid();

        var share = original.ShareAs(sharer, "  À voir absolument !  ", PostBuilder.Now).Value;

        Assert.Equal(sharer, share.AuthorId);
        Assert.Equal("À voir absolument !", share.Description);
        Assert.Equal(original.Id, share.SharedPostId);
        Assert.Equal(original.TradeId, share.TradeId);
        Assert.Equal(original.CityId, share.CityId);
        Assert.Equal(1, original.SharesCount);
        var shared = Assert.IsType<PostShared>(Assert.Single(share.GetDomainEvents()));
        Assert.Equal(original.AuthorId, shared.OriginalAuthorId);
        Assert.Equal(share.Id, shared.ShareId);
        Assert.Empty(original.GetDomainEvents());
    }

    [Fact]
    public void Un_partage_sans_texte_est_permis()
    {
        var share = PostBuilder.Published().ShareAs(Guid.NewGuid(), null, PostBuilder.Now);

        Assert.True(share.IsSuccess);
        Assert.Equal("", share.Value.Description);
    }

    [Fact]
    public void Un_texte_de_partage_trop_long_est_refuse_sans_toucher_au_compteur()
    {
        var original = PostBuilder.Published();

        var share = original.ShareAs(Guid.NewGuid(), new string('b', SocialErrors.MaxShareTextLength + 1), PostBuilder.Now);

        Assert.Equal(SocialErrors.ShareTextTooLong, share.Error);
        Assert.Equal(0, original.SharesCount);
    }

    [Fact]
    public void L_auteur_ajoute_des_photos_a_la_suite_des_existantes()
    {
        var post = PostBuilder.Published(photos: ["a.png", "b.png"]);

        var added = post.AddPhotos(post.AuthorId, ["c.png"]);

        var photo = Assert.Single(added.Value);
        Assert.Equal("c.png", photo.Url);
        Assert.Equal(2, photo.SortOrder);
        Assert.Equal(post.Id, photo.PostId);
        Assert.NotEqual(Guid.Empty, photo.Id);
        Assert.Equal(3, post.Photos.Count);
    }

    [Fact]
    public void Seul_l_auteur_ajoute_des_photos()
    {
        var post = PostBuilder.Published(photos: ["a.png"]);

        Assert.Equal(SocialErrors.NotAllowed, post.AddPhotos(Guid.NewGuid(), ["x.png"]).Error);
        Assert.Single(post.Photos);
    }

    [Fact]
    public void Ajouter_des_photos_demande_au_moins_un_fichier()
    {
        var post = PostBuilder.Published();

        Assert.Equal(SocialErrors.NoPhotoFile, post.AddPhotos(post.AuthorId, []).Error);
    }

    [Fact]
    public void Seul_l_auteur_supprime_sa_publication()
    {
        var post = PostBuilder.Published();

        Assert.True(post.CheckCanDelete(post.AuthorId).IsSuccess);
        Assert.Equal(SocialErrors.NotAllowed, post.CheckCanDelete(Guid.NewGuid()).Error);
    }
}
