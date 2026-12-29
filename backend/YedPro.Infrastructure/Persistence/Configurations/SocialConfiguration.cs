using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace YedPro.Infrastructure.Persistence.Configurations;

/// <summary>
/// Agrégat Publication : réactions et commentaires exposés en lecture seule (champs privés), photos par la navigation.
/// Les propriétés à setter privé restent mappées comme avant (même schéma).
/// </summary>
internal sealed class PostConfiguration : IEntityTypeConfiguration<Post>
{
    public void Configure(EntityTypeBuilder<Post> b)
    {
        b.HasIndex(p => p.CreatedAt);
        b.HasOne(p => p.Author).WithMany()
            .HasForeignKey(p => p.AuthorId)
            .OnDelete(DeleteBehavior.Cascade);
        b.HasOne(p => p.Trade).WithMany(t => t.Posts)
            .HasForeignKey(p => p.TradeId)
            .OnDelete(DeleteBehavior.Restrict);
        b.HasOne(p => p.City).WithMany()
            .HasForeignKey(p => p.CityId)
            .OnDelete(DeleteBehavior.Restrict);
        // Partage d'une publication.
        b.HasOne(p => p.SharedPost).WithMany()
            .HasForeignKey(p => p.SharedPostId).OnDelete(DeleteBehavior.NoAction);

        b.Navigation(p => p.Likes).HasField("_likes").UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(p => p.Comments).HasField("_comments").UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(p => p.Hashtags).HasField("_hashtags").UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class PostHashtagConfiguration : IEntityTypeConfiguration<PostHashtag>
{
    private const string ExactCollation = "Latin1_General_100_BIN2";

    public void Configure(EntityTypeBuilder<PostHashtag> b)
    {
        b.HasKey(h => new { h.PostId, h.Tag });
        b.HasIndex(h => h.Tag);
        // Comparaison exacte : le domaine a déjà retiré majuscules et accents de Tag ; Label garde l'écriture de l'auteur.
        b.Property(h => h.Tag).HasMaxLength(Hashtags.MaxLength).UseCollation(ExactCollation);
        b.Property(h => h.Label).HasMaxLength(Hashtags.MaxLength).UseCollation(ExactCollation);
        b.HasOne(h => h.Post).WithMany(p => p.Hashtags)
            .HasForeignKey(h => h.PostId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class StoryConfiguration : IEntityTypeConfiguration<Story>
{
    public void Configure(EntityTypeBuilder<Story> b)
    {
        b.HasOne(s => s.Author).WithMany()
            .HasForeignKey(s => s.AuthorId)
            .OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(s => s.ExpiresAt);
    }
}

internal sealed class PostPhotoConfiguration : IEntityTypeConfiguration<PostPhoto>
{
    public void Configure(EntityTypeBuilder<PostPhoto> b) =>
        b.HasOne(pp => pp.Post).WithMany(p => p.Photos)
            .HasForeignKey(pp => pp.PostId).OnDelete(DeleteBehavior.Cascade);
}

internal sealed class PostLikeConfiguration : IEntityTypeConfiguration<PostLike>
{
    public void Configure(EntityTypeBuilder<PostLike> b)
    {
        b.HasKey(pl => new { pl.PostId, pl.UserId });
        b.HasOne(pl => pl.Post).WithMany(p => p.Likes)
            .HasForeignKey(pl => pl.PostId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(pl => pl.User).WithMany()
            .HasForeignKey(pl => pl.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class PostCommentConfiguration : IEntityTypeConfiguration<PostComment>
{
    public void Configure(EntityTypeBuilder<PostComment> b)
    {
        b.HasOne(c => c.Post).WithMany(p => p.Comments)
            .HasForeignKey(c => c.PostId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(c => c.User).WithMany()
            .HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Restrict);
        // Réponses : supprimées par le domaine avec leur commentaire (SQL Server refuse une cascade sur la même table).
        b.HasOne(c => c.Parent).WithMany()
            .HasForeignKey(c => c.ParentId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed class HiddenPostConfiguration : IEntityTypeConfiguration<HiddenPost>
{
    public void Configure(EntityTypeBuilder<HiddenPost> b)
    {
        b.HasKey(h => new { h.UserId, h.PostId });
        b.HasOne(h => h.Post).WithMany()
            .HasForeignKey(h => h.PostId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(h => h.User).WithMany()
            .HasForeignKey(h => h.UserId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed class SavedPostConfiguration : IEntityTypeConfiguration<SavedPost>
{
    public void Configure(EntityTypeBuilder<SavedPost> b)
    {
        b.HasKey(s => new { s.UserId, s.PostId });
        b.HasOne(s => s.Post).WithMany()
            .HasForeignKey(s => s.PostId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne(s => s.User).WithMany()
            .HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed class UserBlockConfiguration : IEntityTypeConfiguration<UserBlock>
{
    public void Configure(EntityTypeBuilder<UserBlock> b)
    {
        b.HasKey(x => new { x.BlockerId, x.BlockedId });
        b.HasOne(x => x.Blocker).WithMany()
            .HasForeignKey(x => x.BlockerId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne(x => x.Blocked).WithMany()
            .HasForeignKey(x => x.BlockedId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed class FollowConfiguration : IEntityTypeConfiguration<Follow>
{
    public void Configure(EntityTypeBuilder<Follow> b)
    {
        b.HasKey(f => new { f.FollowerId, f.ArtisanId });
        b.HasOne(f => f.Follower).WithMany()
            .HasForeignKey(f => f.FollowerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(f => f.Artisan).WithMany()
            .HasForeignKey(f => f.ArtisanId).OnDelete(DeleteBehavior.Restrict);
    }
}
