using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class PostReactionTests
{
    private static readonly Guid Reader = Guid.NewGuid();

    /// <summary>Publication sur laquelle <see cref="Reader"/> a déjà réagi (réaction renvoyée, événement consommé).</summary>
    private static (Post Post, PostLike Like) WithReaction(ReactionType reaction)
    {
        var post = PostBuilder.Published();
        var like = post.React(Reader, reaction, null, PostBuilder.Now).Value.Added!;
        post.ClearDomainEvents();
        return (post, like);
    }

    [Fact]
    public void Une_premiere_reaction_est_ajoutee_comptee_et_annoncee()
    {
        var post = PostBuilder.Published();

        var change = post.React(Reader, ReactionType.Love, null, PostBuilder.Now).Value;

        Assert.Equal(ReactionType.Love, change.MyReaction);
        Assert.NotNull(change.Added);
        Assert.Equal(ReactionType.Love, change.Added!.Reaction);
        Assert.Equal(Reader, change.Added.UserId);
        Assert.Null(change.Removed);
        Assert.Equal(1, post.LikesCount);
        var reacted = Assert.IsType<PostReacted>(Assert.Single(post.GetDomainEvents()));
        Assert.Equal(post.AuthorId, reacted.PostAuthorId);
        Assert.Equal(ReactionType.Love, reacted.Reaction);
    }

    [Fact]
    public void Changer_de_reaction_ne_change_pas_le_compteur_et_n_annonce_rien()
    {
        var (post, like) = WithReaction(ReactionType.Love);

        var change = post.React(Reader, ReactionType.Bravo, like, PostBuilder.Now).Value;

        Assert.Equal(ReactionType.Bravo, change.MyReaction);
        Assert.Equal(ReactionType.Bravo, like.Reaction);
        Assert.Null(change.Added);
        Assert.Null(change.Removed);
        Assert.Equal(1, post.LikesCount);
        Assert.Empty(post.GetDomainEvents());
    }

    [Fact]
    public void Choisir_deux_fois_la_meme_reaction_la_retire()
    {
        var (post, like) = WithReaction(ReactionType.Love);

        var change = post.React(Reader, ReactionType.Love, like, PostBuilder.Now).Value;

        Assert.Null(change.MyReaction);
        Assert.Same(like, change.Removed);
        Assert.Equal(0, post.LikesCount);
    }

    [Fact]
    public void J_aime_en_bascule()
    {
        var post = PostBuilder.Published();

        var added = post.ToggleLike(Reader, null, PostBuilder.Now);
        Assert.Equal(ReactionType.Like, added.MyReaction);
        Assert.Equal(1, post.LikesCount);

        var removed = post.ToggleLike(Reader, added.Added, PostBuilder.Now);
        Assert.Null(removed.MyReaction);
        Assert.Same(added.Added, removed.Removed);
        Assert.Equal(0, post.LikesCount);
    }

    [Fact]
    public void J_aime_sur_une_autre_reaction_la_retire()
    {
        var (post, like) = WithReaction(ReactionType.Wow);

        var change = post.ToggleLike(Reader, like, PostBuilder.Now);

        Assert.Null(change.MyReaction);
        Assert.Same(like, change.Removed);
    }

    [Fact]
    public void Retirer_sans_reaction_ne_change_rien()
    {
        var post = PostBuilder.Published();

        var change = post.RemoveReaction(Reader, null, PostBuilder.Now);

        Assert.Equal(new ReactionChange(null, null, null), change);
        Assert.Equal(0, post.LikesCount);
        Assert.Empty(post.GetDomainEvents());
    }

    [Fact]
    public void Le_compteur_de_reactions_ne_devient_jamais_negatif()
    {
        var (post, like) = WithReaction(ReactionType.Like);
        post.LikesCount = 0; // compteur désynchronisé (données anciennes)

        post.RemoveReaction(Reader, like, PostBuilder.Now);

        Assert.Equal(0, post.LikesCount);
    }

    [Fact]
    public void Une_reaction_inconnue_est_refusee()
    {
        var post = PostBuilder.Published();

        Assert.Equal(SocialErrors.UnknownReaction, post.React(Reader, (ReactionType)9, null, PostBuilder.Now).Error);
        Assert.Equal(0, post.LikesCount);
    }

    [Fact]
    public void La_reaction_d_un_autre_utilisateur_n_est_pas_acceptee()
    {
        var (post, like) = WithReaction(ReactionType.Like);

        Assert.Throws<DomainException>(() => post.RemoveReaction(Guid.NewGuid(), like, PostBuilder.Now));
    }
}
