using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace YedPro.Infrastructure.Identity;

/// <summary>
/// Marque du mot de passe placée dans chaque jeton : elle change avec lui, donc les jetons remis avant ne passent plus.
/// Elle ne permet pas de retrouver le mot de passe (empreinte d'une empreinte salée).
/// </summary>
public static class SessionMark
{
    public const string ClaimType = "ses";

    public static string Of(Guid userId, string? passwordHash) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{userId:N}|{passwordHash}")), 0, 8);
}

/// <summary>Connexions temps réel ouvertes, pour pouvoir les couper (suspension, nouveau mot de passe). Singleton.</summary>
public sealed class LiveConnections
{
    private readonly ConcurrentDictionary<string, (Guid UserId, Action Abort)> _open = new();

    public void Add(string connectionId, Guid userId, Action abort) => _open[connectionId] = (userId, abort);

    public void Remove(string connectionId) => _open.TryRemove(connectionId, out _);

    public void Close(Guid userId)
    {
        foreach (var (_, connection) in _open)
            if (connection.UserId == userId) connection.Abort();
    }
}
