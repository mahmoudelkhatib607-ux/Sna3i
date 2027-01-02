using Microsoft.EntityFrameworkCore;
using YedPro.Application.Moderation;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

/// <summary>
/// Publications, commentaires, annonces et comptes visés par les signalements. Écrit des entités du contexte Social
/// (suppression d'une publication ou d'un commentaire, compteur de commentaires).
/// </summary>
internal sealed class ReportTargets(AppDbContext db) : IReportTargets
{
    public async Task<bool> ExistsAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default) =>
        targetType switch
        {
            ReportTargetType.Post => await db.Posts.AnyAsync(p => p.Id == targetId, ct),
            ReportTargetType.Comment => await db.PostComments.AnyAsync(c => c.Id == targetId, ct),
            ReportTargetType.Listing => await db.Listings.AnyAsync(l => l.Id == targetId, ct),
            ReportTargetType.JobRequest => await db.JobRequests.AnyAsync(j => j.Id == targetId, ct),
            ReportTargetType.Story => await db.Stories.AnyAsync(s => s.Id == targetId, ct),
            ReportTargetType.User => await db.Users.AnyAsync(u => u.Id == targetId, ct),
            _ => false
        };

    public async Task<Guid?> FindAuthorAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default) =>
        targetType switch
        {
            ReportTargetType.Post => await db.Posts.Where(p => p.Id == targetId)
                .Select(p => (Guid?)p.AuthorId).FirstOrDefaultAsync(ct),
            ReportTargetType.Comment => await db.PostComments.Where(c => c.Id == targetId)
                .Select(c => (Guid?)c.UserId).FirstOrDefaultAsync(ct),
            ReportTargetType.Listing => await db.Listings.Where(l => l.Id == targetId)
                .Select(l => (Guid?)l.SellerId).FirstOrDefaultAsync(ct),
            ReportTargetType.JobRequest => await db.JobRequests.Where(j => j.Id == targetId)
                .Select(j => (Guid?)j.ClientId).FirstOrDefaultAsync(ct),
            ReportTargetType.Story => await db.Stories.Where(s => s.Id == targetId)
                .Select(s => (Guid?)s.AuthorId).FirstOrDefaultAsync(ct),
            _ => targetId
        };

    public async Task<ReportTarget?> DescribeAsync(ReportTargetType targetType, Guid targetId, CancellationToken ct = default)
    {
        var target = targetType switch
        {
            ReportTargetType.Post => await db.Posts.Where(p => p.Id == targetId)
                .Select(p => new ReportTarget(p.AuthorId, p.Description)).FirstOrDefaultAsync(ct),
            ReportTargetType.Comment => await db.PostComments.Where(c => c.Id == targetId)
                .Select(c => new ReportTarget(c.UserId, c.Body)).FirstOrDefaultAsync(ct),
            ReportTargetType.Listing => await db.Listings.Where(l => l.Id == targetId)
                .Select(l => new ReportTarget(l.SellerId, l.Title)).FirstOrDefaultAsync(ct),
            ReportTargetType.JobRequest => await db.JobRequests.Where(j => j.Id == targetId)
                .Select(j => new ReportTarget(j.ClientId, j.Title)).FirstOrDefaultAsync(ct),
            ReportTargetType.Story => await db.Stories.Where(s => s.Id == targetId)
                .Select(s => new ReportTarget(s.AuthorId, s.Caption)).FirstOrDefaultAsync(ct),
            _ => new ReportTarget(targetId, null)
        };
        return target is { Excerpt: { } text } ? target with { Excerpt = SocialRules.Plain(text) } : target;
    }

    public async Task DeletePostAsync(Guid postId, CancellationToken ct = default)
    {
        var post = await db.Posts.FindAsync([postId], ct);
        if (post is not null) await PostProjection.DeleteAsync(db, post);
    }

    public async Task DeleteListingAsync(Guid listingId, CancellationToken ct = default)
    {
        if (await db.Listings.FindAsync([listingId], ct) is { } listing) db.Listings.Remove(listing);
    }

    public async Task DeleteJobRequestAsync(Guid jobRequestId, CancellationToken ct = default)
    {
        if (await db.JobRequests.FindAsync([jobRequestId], ct) is { } job) db.JobRequests.Remove(job);
    }

    public async Task DeleteStoryAsync(Guid storyId, CancellationToken ct = default)
    {
        if (await db.Stories.FindAsync([storyId], ct) is { } story) db.Stories.Remove(story);
    }

    public async Task DeleteCommentAsync(Guid commentId, CancellationToken ct = default)
    {
        var comment = await db.PostComments.Include(c => c.Post).FirstOrDefaultAsync(c => c.Id == commentId, ct);
        if (comment is null) return;
        var replies = await db.PostComments.Where(c => c.ParentId == commentId).ToListAsync(ct);
        comment.Post.RemoveComment(comment, replies, comment.UserId, isModerator: true);
        db.PostComments.RemoveRange([comment, .. replies]);
    }
}
