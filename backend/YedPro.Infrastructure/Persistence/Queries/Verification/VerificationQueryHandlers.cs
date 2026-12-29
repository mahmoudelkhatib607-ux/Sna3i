using Microsoft.EntityFrameworkCore;
using YedPro.Application.Verification.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Verification;

internal sealed class GetMyVerificationHandler(AppDbContext db) : IQueryHandler<GetMyVerificationQuery, VerificationStatusDto>
{
    public async Task<Result<VerificationStatusDto>> Handle(GetMyVerificationQuery query, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().Include(u => u.ArtisanProfile).FirstAsync(u => u.Id == query.UserId, ct);
        var documents = await db.VerificationDocuments.Where(d => d.UserId == query.UserId)
            .OrderBy(d => d.Type).ThenByDescending(d => d.UploadedAt)
            .Select(d => new VerificationDocumentDto(d.Id, d.Type, d.Status, d.OriginalName, d.ContentType, d.Size, d.UploadedAt, d.ReviewNote))
            .ToListAsync(ct);
        return new VerificationStatusDto(user.PhoneNumber, user.PhoneNumberConfirmed,
            user.ArtisanProfile is not null, user.ArtisanProfile?.IsVerified == true, documents);
    }
}

internal sealed class GetVerificationFileHandler(AppDbContext db, IPrivateDocumentStore files)
    : IQueryHandler<GetVerificationFileQuery, PrivateFile>
{
    public async Task<Result<PrivateFile>> Handle(GetVerificationFileQuery query, CancellationToken ct)
    {
        var document = await db.VerificationDocuments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == query.DocumentId, ct);
        if (document is null || !document.CanBeReadBy(query.UserId, query.IsAdmin)) return VerificationErrors.NotFound;
        return files.FindPath(document.StoredName) is { } path
            ? new PrivateFile(path, document.ContentType)
            : VerificationErrors.NotFound;
    }
}
