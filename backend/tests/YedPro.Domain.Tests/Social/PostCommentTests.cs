using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class PostCommentTests
{
    [Fact]
    public void Un_commentaire_est_nettoye_compte_et_annonce()
    {
        var post = PostBuilder.Published();
        var reader = Guid.NewGuid();

        var comment = post.AddComment(reader, "  Très beau travail, bravo !  ", PostBuilder.Now).Value;

        Assert.Equal("Très beau travail, bravo !", comment.Body);
        Assert.Equal(post.Id, comment.PostId);
        Assert.Equal(reader, comment.UserId);
        Assert.Equal(PostBuilder.Now, comment.CreatedAt);
        Assert.Equal(1, post.CommentsCount);
        var commented = Assert.IsType<PostCommented>(Assert.Single(post.GetDomainEvents()));
        Assert.Equal(comment.Id, commented.CommentId);
        Assert.Equal(post.AuthorId, commented.PostAuthorId);
        Assert.Equal("Très beau travail, bravo !", commented.Body);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Un_commentaire_vide_est_refuse(string? body)
    {
        var post = PostBuilder.Published();

        Assert.Equal(SocialErrors.EmptyComment, post.AddComment(Guid.NewGuid(), body, PostBuilder.Now).Error);
        Assert.Equal(0, post.CommentsCount);
        Assert.Empty(post.GetDomainEvents());
    }

    [Fact]
    public void Un_commentaire_trop_long_est_refuse()
    {
        var post = PostBuilder.Published();

        var tooLong = new string('a', SocialErrors.MaxCommentLength + 1);
        Assert.Equal(SocialErrors.CommentTooLong, post.AddComment(Guid.NewGuid(), tooLong, PostBuilder.Now).Error);
        Assert.True(post.AddComment(Guid.NewGuid(), new string('a', SocialErrors.MaxCommentLength), PostBuilder.Now).IsSuccess);
    }

    [Fact]
    public void Un_commentaire_se_supprime_par_son_auteur_l_auteur_de_la_publication_ou_la_moderation()
    {
        var post = PostBuilder.Published();
        var reader = Guid.NewGuid();
        var comment = post.AddComment(reader, "Bonjour", PostBuilder.Now).Value;

        Assert.True(post.RemoveComment(comment, [], reader, isModerator: false).IsSuccess);
        Assert.True(post.RemoveComment(comment, [], post.AuthorId, isModerator: false).IsSuccess);
        Assert.True(post.RemoveComment(comment, [], Guid.NewGuid(), isModerator: true).IsSuccess);
    }

    [Fact]
    public void Un_tiers_ne_supprime_pas_un_commentaire()
    {
        var post = PostBuilder.Published();
        var comment = post.AddComment(Guid.NewGuid(), "Bonjour", PostBuilder.Now).Value;

        Assert.Equal(SocialErrors.NotAllowed, post.RemoveComment(comment, [], Guid.NewGuid(), isModerator: false).Error);
        Assert.Equal(1, post.CommentsCount);
    }

    [Fact]
    public void Le_compteur_de_commentaires_ne_devient_jamais_negatif()
    {
        var post = PostBuilder.Published();
        var comment = post.AddComment(Guid.NewGuid(), "Bonjour", PostBuilder.Now).Value;

        post.RemoveComment(comment, [], post.AuthorId, false);
        post.RemoveComment(comment, [], post.AuthorId, false);

        Assert.Equal(0, post.CommentsCount);
    }

    [Fact]
    public void Le_commentaire_d_une_autre_publication_n_est_pas_accepte()
    {
        var post = PostBuilder.Published();
        var other = PostBuilder.Published();
        var comment = other.AddComment(Guid.NewGuid(), "Bonjour", PostBuilder.Now).Value;

        Assert.Throws<DomainException>(() => post.RemoveComment(comment, [], post.AuthorId, false));
    }
}
