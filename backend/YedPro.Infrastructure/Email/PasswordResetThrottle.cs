using System.Collections.Concurrent;

namespace YedPro.Infrastructure.Email;

/// <summary>Au plus 3 e-mails de réinitialisation par compte et par heure, en mémoire (instance unique). Singleton.</summary>
internal sealed class PasswordResetThrottle : IPasswordResetThrottle
{
    private const int MaxPerWindow = 3;
    private static readonly TimeSpan Window = TimeSpan.FromHours(1);
    private readonly ConcurrentDictionary<Guid, DateTime[]> _sent = new();

    public bool TrySend(Guid userId, DateTime nowUtc)
    {
        var allowed = false;
        _sent.AddOrUpdate(userId, _ => { allowed = true; return [nowUtc]; }, (_, past) =>
        {
            var recent = past.Where(d => nowUtc - d < Window).ToArray();
            allowed = recent.Length < MaxPerWindow;
            return allowed ? [.. recent, nowUtc] : recent;
        });
        return allowed;
    }
}
