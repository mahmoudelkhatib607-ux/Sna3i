using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class CommentReplyTests
{
    private readonly Post _post = PostBuilder.Published();
    private readonly PostComment _comment;

    public CommentReplyTests()
    {
        _comment = _post.AddComment(Guid.NewGuid(), "Combien pour un travail similaire ?", PostBuilder.Now).Value;
        _post.ClearDomainEvents();
    }

    [Fact]
    public void Une_reponse_est_rattachee_au_commentaire_et_annonce_son_auteur()
    {
        var reply = _post.AddComment(_post.AuthorId, "Je vous écris en privé.", PostBuilder.Now, _comment).Value;

        Assert.Equal(_comment.Id, reply.ParentId);
        Assert.Equal(2, _post.CommentsCount);
        var commented = Assert.IsType<PostCommented>(Assert.Single(_post.GetDomainEvents()));
        Assert.Equal(_comment.UserId, commented.RepliedToUserId);
    }

    [Fact]
    public void Un_commentaire_direct_ne_repond_a_personne()
    {
        var other = _post.AddComment(Guid.NewGuid(), "Bravo", PostBuilder.Now).Value;

        Assert.Null(other.ParentId);
        Assert.Null(Assert.IsType<PostCommented>(Assert.Single(_post.GetDomainEvents())).RepliedToUserId);
    }

    [Fact]
    public void Repondre_a_une_reponse_reste_sous_le_meme_commentaire()
    {
        var first = _post.AddComment(_post.AuthorId, "Environ 800 DT", PostBuilder.Now, _comment).Value;
        _post.ClearDomainEvents();

        var second = _post.AddComment(_comment.UserId, "Merci", PostBuilder.Now, first).Value;

        Assert.Equal(_comment.Id, second.ParentId);
        Assert.Equal(_post.AuthorId, Assert.IsType<PostCommented>(Assert.Single(_post.GetDomainEvents())).RepliedToUserId);
    }

    [Fact]
    public void On_ne_repond_pas_au_commentaire_d_une_autre_publication() =>
        Assert.Throws<DomainException>(() => PostBuilder.Published().AddComment(Guid.NewGuid(), "Bonjour", PostBuilder.Now, _comment));

    [Fact]
    public void Supprimer_un_commentaire_retire_aussi_ses_reponses_du_compteur()
    {
        _post.AddComment(Guid.NewGuid(), "Bravo", PostBuilder.Now);
        PostComment[] replies =
        [
            _post.AddComment(_post.AuthorId, "Merci", PostBuilder.Now, _comment).Value,
            _post.AddComment(_comment.UserId, "Avec plaisir", PostBuilder.Now, _comment).Value
        ];

        Assert.True(_post.RemoveComment(_comment, replies, _comment.UserId, isModerator: false).IsSuccess);
        Assert.Equal(1, _post.CommentsCount);
    }

    [Fact]
    public void Supprimer_une_reponse_garde_le_commentaire()
    {
        var reply = _post.AddComment(_post.AuthorId, "Merci", PostBuilder.Now, _comment).Value;

        Assert.True(_post.RemoveComment(reply, [], _post.AuthorId, isModerator: false).IsSuccess);
        Assert.Equal(1, _post.CommentsCount);
    }

    [Fact]
    public void Seules_les_reponses_de_ce_commentaire_partent_avec_lui()
    {
        var other = _post.AddComment(Guid.NewGuid(), "Bravo", PostBuilder.Now).Value;

        Assert.Throws<DomainException>(() => _post.RemoveComment(_comment, [other], _comment.UserId, isModerator: false));
        Assert.Equal(2, _post.CommentsCount);
    }
}
