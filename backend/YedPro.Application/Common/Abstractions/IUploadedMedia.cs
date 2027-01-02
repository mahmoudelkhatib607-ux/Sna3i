namespace YedPro.Application.Common.Abstractions;

/// <summary>Photos, vidéos et sons déjà téléversés sur YedPro.</summary>
public interface IUploadedMedia
{
    /// <summary>
    /// Adresse officielle d'un fichier téléversé sur YedPro ; null si l'adresse désigne autre chose (autre site, script, fichier
    /// absent). Une adresse étrangère révélerait l'adresse Internet des visiteurs, ou exécuterait du code chez eux.
    /// </summary>
    string? Canonical(string? url);
}

public static class UploadedMediaExtensions
{
    /// <summary>Toutes les adresses officielles, dans le même ordre ; null si une seule n'est pas un fichier de YedPro.</summary>
    /// <param name="known">Adresses déjà enregistrées, gardées telles quelles.</param>
    public static IReadOnlyList<string>? CanonicalAll(this IUploadedMedia media, IEnumerable<string>? urls, IReadOnlyCollection<string>? known = null)
    {
        var result = new List<string>();
        foreach (var url in urls ?? [])
        {
            if ((known?.Contains(url) == true ? url : media.Canonical(url)) is not { } official) return null;
            result.Add(official);
        }
        return result;
    }
}
