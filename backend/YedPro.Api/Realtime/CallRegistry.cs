namespace YedPro.Api.Realtime;

/// <summary>
/// État en mémoire des appels audio / vidéo (WebRTC). Le serveur ne transporte
/// aucun flux média : il relaie seulement la signalisation (offre, réponse, ICE)
/// entre les deux connexions SignalR engagées dans l'appel.
/// Singleton thread-safe ; l'état est perdu au redémarrage (appels en cours coupés).
/// </summary>
public class CallRegistry
{
    public sealed class Call
    {
        public Guid ConversationId { get; init; }
        /// <summary>"audio" ou "video".</summary>
        public string Kind { get; init; } = "audio";
        public Guid CallerId { get; init; }
        public Guid CalleeId { get; init; }
        public string CallerConnection { get; init; } = "";
        /// <summary>Connexion (onglet) de l'appelé qui a décroché ; null tant que ça sonne.</summary>
        public string? CalleeConnection { get; set; }
        public DateTime? AcceptedAt { get; set; }
        /// <summary>Affichage de l'appel entrant (renvoyé à l'appelé quand il ouvre l'appli depuis la notification).</summary>
        public string CallerName { get; init; } = "";
        public string? CallerAvatarUrl { get; init; }
        public DateTime StartedAt { get; init; } = DateTime.UtcNow;
    }

    private readonly object _lock = new();
    private readonly Dictionary<string, Call> _byConnection = new(); // connexion engagée -> appel

    /// <summary>Vrai si l'utilisateur appelle, sonne ou est déjà en communication.</summary>
    public bool IsBusy(Guid userId)
    {
        lock (_lock) return _byConnection.Values.Any(c => c.CallerId == userId || c.CalleeId == userId);
    }

    public bool TryStart(Call call)
    {
        lock (_lock)
        {
            if (_byConnection.ContainsKey(call.CallerConnection)) return false;
            _byConnection[call.CallerConnection] = call;
            return true;
        }
    }

    /// <summary>L'appelé décroche depuis <paramref name="calleeConnection"/>. Null si l'appel n'existe plus.</summary>
    public Call? Accept(string callerConnection, string calleeConnection, Guid calleeId)
    {
        lock (_lock)
        {
            if (!_byConnection.TryGetValue(callerConnection, out var c)
                || c.CalleeId != calleeId || c.CalleeConnection is not null
                || _byConnection.ContainsKey(calleeConnection))
                return null;
            c.CalleeConnection = calleeConnection;
            c.AcceptedAt = DateTime.UtcNow;
            _byConnection[calleeConnection] = c;
            return c;
        }
    }

    /// <summary>L'appelé refuse un appel qui sonne. Null si l'appel n'existe plus.</summary>
    public Call? Reject(string callerConnection, Guid calleeId)
    {
        lock (_lock)
        {
            if (!_byConnection.TryGetValue(callerConnection, out var c)
                || c.CalleeId != calleeId || c.CalleeConnection is not null)
                return null;
            _byConnection.Remove(callerConnection);
            return c;
        }
    }

    /// <summary>Termine l'appel porté par cette connexion (raccroché, annulé, pas de réponse).</summary>
    public Call? Remove(string connectionId)
    {
        lock (_lock) return RemoveUnsafe(connectionId);
    }

    /// <summary>Appel qui sonne pour cet utilisateur (personne n'a encore décroché), sinon null.</summary>
    public Call? RingingFor(Guid calleeId)
    {
        lock (_lock) return _byConnection.Values.FirstOrDefault(c => c.CalleeId == calleeId && c.CalleeConnection is null);
    }

    /// <summary>Connexion de l'autre participant d'un appel décroché, sinon null.</summary>
    public string? PeerOf(string connectionId)
    {
        lock (_lock)
        {
            if (!_byConnection.TryGetValue(connectionId, out var c) || c.CalleeConnection is null) return null;
            return connectionId == c.CallerConnection ? c.CalleeConnection : c.CallerConnection;
        }
    }

    private Call? RemoveUnsafe(string connectionId)
    {
        if (!_byConnection.TryGetValue(connectionId, out var c)) return null;
        _byConnection.Remove(c.CallerConnection);
        if (c.CalleeConnection is not null) _byConnection.Remove(c.CalleeConnection);
        return c;
    }
}
