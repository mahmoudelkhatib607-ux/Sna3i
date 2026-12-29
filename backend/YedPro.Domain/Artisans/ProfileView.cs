using System.Security.Cryptography;
using System.Text;

namespace YedPro.Domain.Artisans;

/// <summary>
/// Visite d'un profil artisan pour le tableau de bord : une seule par visiteur, par profil et par jour
/// (jour à l'heure de Tunis), ce qui donne des vues uniques.
/// </summary>
public sealed class ProfileView : Entity<long>
{
    private ProfileView() { } // EF Core

    public Guid ArtisanId { get; private set; }
    /// <summary>Id de l'utilisateur connecté, ou empreinte anonyme (hachée) pour les visiteurs.</summary>
    public string VisitorKey { get; private set; } = string.Empty;
    public DateOnly Day { get; private set; }       // jour à l'heure de Tunis
    public DateTime ViewedAt { get; private set; }

    /// <summary>Visite du profil de <paramref name="artisanId"/> par ce visiteur, maintenant.</summary>
    public static ProfileView Record(Guid artisanId, string visitorKey, DateTime nowUtc)
    {
        if (string.IsNullOrEmpty(visitorKey)) throw new DomainException("Visiteur inconnu.");
        return new ProfileView
        {
            ArtisanId = artisanId,
            VisitorKey = visitorKey,
            Day = DateOnly.FromDateTime(TunisTime.ToLocal(nowUtc)),
            ViewedAt = nowUtc
        };
    }

    /// <summary>
    /// Clé du visiteur : l'id de l'utilisateur connecté, sinon « a: » suivi d'une empreinte hachée
    /// (adresse IP et navigateur) qui ne permet pas de retrouver le visiteur.
    /// </summary>
    public static string VisitorKeyFor(Guid? viewerId, string? anonymousFingerprint) =>
        viewerId?.ToString("N")
        ?? "a:" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(anonymousFingerprint ?? string.Empty)))[..32];
}
