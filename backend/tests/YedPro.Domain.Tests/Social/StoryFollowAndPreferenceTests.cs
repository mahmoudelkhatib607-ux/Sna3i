using YedPro.Domain.Social;

namespace YedPro.Domain.Tests.Social;

public class StoryFollowAndPreferenceTests
{
    private static readonly DateTime Now = PostBuilder.Now;

    [Fact]
    public void Une_story_expire_24_heures_apres_sa_publication()
    {
        var author = Guid.NewGuid();

        var story = Story.Publish(author, "https://cdn/x.png", "Chantier du jour", Now).Value;

        Assert.Equal(author, story.AuthorId);
        Assert.Equal("Chantier du jour", story.Caption);
        Assert.Equal(Now, story.CreatedAt);
        Assert.Equal(Now.AddHours(24), story.ExpiresAt);
        Assert.True(story.IsActive(Now.AddHours(23)));
        Assert.False(story.IsActive(Now.AddHours(24)));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void Une_story_demande_un_media(string? mediaUrl)
    {
        Assert.Equal(SocialErrors.StoryMediaRequired, Story.Publish(Guid.NewGuid(), mediaUrl, null, Now).Error);
    }

    [Fact]
    public void Suivre_un_artisan_est_annonce()
    {
        var follower = Guid.NewGuid();
        var artisan = Guid.NewGuid();

        var follow = Follow.Create(follower, artisan, Now);

        Assert.Equal(follower, follow.FollowerId);
        Assert.Equal(artisan, follow.ArtisanId);
        Assert.Equal(Now, follow.CreatedAt);
        var followed = Assert.IsType<ArtisanFollowed>(Assert.Single(follow.GetDomainEvents()));
        Assert.Equal(artisan, followed.ArtisanId);
    }

    [Fact]
    public void On_ne_se_suit_pas_soi_meme()
    {
        var me = Guid.NewGuid();

        var ex = Assert.Throws<DomainException>(() => Follow.Create(me, me, Now));
        Assert.Equal(SocialErrors.CannotFollowSelf.Message, ex.Message);
    }

    [Fact]
    public void Masquer_et_enregistrer_sont_dates()
    {
        var user = Guid.NewGuid();
        var post = Guid.NewGuid();

        var hidden = HiddenPost.Create(user, post, Now);
        var saved = SavedPost.Create(user, post, Now);

        Assert.Equal((user, post, Now), (hidden.UserId, hidden.PostId, hidden.CreatedAt));
        Assert.Equal((user, post, Now), (saved.UserId, saved.PostId, saved.CreatedAt));
    }

    [Fact]
    public void On_ne_se_bloque_pas_soi_meme()
    {
        var me = Guid.NewGuid();

        Assert.Throws<DomainException>(() => UserBlock.Create(me, me, Now));
        Assert.Equal(Now, UserBlock.Create(me, Guid.NewGuid(), Now).CreatedAt);
    }
}
