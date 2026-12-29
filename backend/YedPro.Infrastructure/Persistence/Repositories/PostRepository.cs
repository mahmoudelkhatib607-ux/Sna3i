using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Repositories;

internal sealed class PostRepository(AppDbContext db) : IPostRepository
{
    public async Task<Post?> GetAsync(Guid id, CancellationToken ct = default) =>
        await db.Posts.FindAsync([id], ct);

    public Task<Post?> GetVisibleAsync(Guid id, Guid viewerId, CancellationToken ct = default) =>
        PostProjection.Visible(db, viewerId).FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<Post?> GetWithPhotosAsync(Guid id, CancellationToken ct = default) =>
        db.Posts.Include(p => p.Photos).FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<bool> ExistsAsync(Guid id, CancellationToken ct = default) =>
        db.Posts.AnyAsync(p => p.Id == id, ct);

    public Task<bool> IsVisibleAsync(Guid id, Guid viewerId, CancellationToken ct = default) =>
        PostProjection.Visible(db, viewerId).AnyAsync(p => p.Id == id, ct);

    public void Add(Post post) => db.Posts.Add(post);

    // Ajout explicite : découvertes par la navigation d'une publication suivie, ces photos (identifiant déjà fixé)
    // seraient prises pour des lignes existantes (UPDATE de 0 ligne → DbUpdateConcurrencyException).
    public void AddPhotos(IEnumerable<PostPhoto> photos) => db.PostPhotos.AddRange(photos);

    public Task DeleteAsync(Post post, CancellationToken ct = default) => PostProjection.DeleteAsync(db, post);

    public async Task<PostLike?> GetReactionAsync(Guid postId, Guid userId, CancellationToken ct = default) =>
        await db.PostLikes.FindAsync([postId, userId], ct);

    public void AddReaction(PostLike reaction) => db.PostLikes.Add(reaction);

    public void RemoveReaction(PostLike reaction) => db.PostLikes.Remove(reaction);

    public Task<PostComment?> GetCommentAsync(Guid postId, Guid commentId, CancellationToken ct = default) =>
        db.PostComments.Include(c => c.Post).FirstOrDefaultAsync(c => c.Id == commentId && c.PostId == postId, ct);

    public async Task<IReadOnlyList<PostComment>> GetRepliesAsync(Guid commentId, CancellationToken ct = default) =>
        await db.PostComments.Where(c => c.ParentId == commentId).ToListAsync(ct);

    public void AddComment(PostComment comment) => db.PostComments.Add(comment);

    public void RemoveComments(IEnumerable<PostComment> comments) => db.PostComments.RemoveRange(comments);
}
