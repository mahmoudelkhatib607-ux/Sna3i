using System.Collections.Concurrent;

namespace YedPro.Infrastructure.Sms;

/// <summary>Limites de la vérification par SMS, en mémoire (suffisant pour une instance unique). Singleton.</summary>
internal sealed class PhoneCodeThrottle : IPhoneCodeThrottle
{
    private static readonly TimeSpan ResendDelay = TimeSpan.FromSeconds(60);
    private const int MaxAttempts = 5;

    private readonly ConcurrentDictionary<Guid, DateTime> _lastSent = new();
    private readonly ConcurrentDictionary<Guid, int> _attempts = new();

    public TimeSpan? RemainingDelay(Guid userId, DateTime nowUtc) =>
        _lastSent.TryGetValue(userId, out var last) && nowUtc - last < ResendDelay ? ResendDelay - (nowUtc - last) : null;

    public void RecordSent(Guid userId, DateTime nowUtc)
    {
        _lastSent[userId] = nowUtc;
        _attempts[userId] = 0;
    }

    public bool TryUseAttempt(Guid userId) => _attempts.AddOrUpdate(userId, 1, (_, n) => n + 1) <= MaxAttempts;

    public void Clear(Guid userId) => _attempts.TryRemove(userId, out _);
}
