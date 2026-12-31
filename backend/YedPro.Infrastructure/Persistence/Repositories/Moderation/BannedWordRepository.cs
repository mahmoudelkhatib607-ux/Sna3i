using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using YedPro.Application.Moderation.Commands;

namespace YedPro.Infrastructure.Persistence.Repositories.Moderation;

/// <summary>Mots interdits ; la liste, lue à chaque publication, est gardée une minute en mémoire.</summary>
internal sealed class BannedWordRepository(AppDbContext db, IMemoryCache cache) : IBannedWordRepository
{
    private const string Key = "banned-words";

    public async Task<IReadOnlyList<BannedWord>> AllAsync(CancellationToken ct = default)
    {
        if (cache.TryGetValue(Key, out IReadOnlyList<BannedWord>? known)) return known!;
        IReadOnlyList<BannedWord> all = await db.BannedWords.AsNoTracking().ToListAsync(ct);
        cache.Set(Key, all, TimeSpan.FromMinutes(1));
        return all;
    }

    public async Task<BannedWord?> GetAsync(int id, CancellationToken ct = default) => await db.BannedWords.FindAsync([id], ct);

    public void Add(BannedWord word) { db.BannedWords.Add(word); ForgetOnceSaved(); }

    public void Remove(BannedWord word) { db.BannedWords.Remove(word); ForgetOnceSaved(); }

    /// <summary>Une liste relue avant l'enregistrement serait déjà périmée.</summary>
    private void ForgetOnceSaved() => db.SavedChanges += (_, _) => cache.Remove(Key);
}
