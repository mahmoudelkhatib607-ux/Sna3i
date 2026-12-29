namespace YedPro.Api.Realtime;

/// <summary>
/// Présence en ligne : un utilisateur est « en ligne » tant qu'il a au moins une
/// connexion au hub de chat (un onglet ouvert). Singleton thread-safe, en mémoire.
/// </summary>
public class PresenceTracker : IOnlineUsers
{
    private readonly object _lock = new();
    private readonly Dictionary<string, Guid> _byConnection = new();
    private readonly Dictionary<Guid, int> _counts = new();

    /// <summary>Vrai si c'est la première connexion de l'utilisateur (il passe en ligne).</summary>
    public bool Connect(string connectionId, Guid userId)
    {
        lock (_lock)
        {
            _byConnection[connectionId] = userId;
            _counts[userId] = _counts.GetValueOrDefault(userId) + 1;
            return _counts[userId] == 1;
        }
    }

    /// <summary>Renvoie l'utilisateur si c'était sa dernière connexion (il passe hors ligne).</summary>
    public Guid? Disconnect(string connectionId)
    {
        lock (_lock)
        {
            if (!_byConnection.Remove(connectionId, out var userId)) return null;
            var n = _counts.GetValueOrDefault(userId) - 1;
            if (n > 0) { _counts[userId] = n; return null; }
            _counts.Remove(userId);
            return userId;
        }
    }

    public bool IsOnline(Guid userId)
    {
        lock (_lock) return _counts.ContainsKey(userId);
    }

    public HashSet<Guid> OnlineAmong(IEnumerable<Guid> userIds)
    {
        lock (_lock) return userIds.Where(_counts.ContainsKey).ToHashSet();
    }
}
