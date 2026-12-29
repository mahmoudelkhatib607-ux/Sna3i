using Microsoft.EntityFrameworkCore;
using YedPro.Application.Artisans.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Artisans;

internal sealed class EnsureAccountExistsHandler(AppDbContext db) : IQueryHandler<EnsureAccountExistsQuery, Unit>
{
    public async Task<Result<Unit>> Handle(EnsureAccountExistsQuery query, CancellationToken ct) =>
        await db.Users.AnyAsync(u => u.Id == query.UserId, ct) ? Unit.Value : ArtisanErrors.NotFound;
}
