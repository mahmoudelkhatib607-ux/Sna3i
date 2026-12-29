using System.Text.RegularExpressions;

namespace YedPro.Domain.Social;

/// <summary>
/// @mentions d'un texte (publication, commentaire) : jetons insérés par le front sous la forme
/// <c>@[Nom Prénom](guid)</c>. Règles pures, sans accès aux données.
/// </summary>
public static partial class Mentions
{
    /// <summary>Au plus 10 personnes prévenues par texte.</summary>
    public const int MaxNotified = 10;

    /// <summary>Longueur de l'extrait cité dans une notification.</summary>
    public const int ExcerptLength = 90;

    [GeneratedRegex(@"@\[([^\]\[]{1,80})\]\(([0-9a-fA-F-]{36})\)")]
    private static partial Regex Token();

    /// <summary>Identifiants mentionnés, sans doublon, dans l'ordre du texte.</summary>
    public static IEnumerable<Guid> Parse(string? text) =>
        string.IsNullOrEmpty(text)
            ? Enumerable.Empty<Guid>()
            : Token().Matches(text).Select(m => Guid.TryParse(m.Groups[2].Value, out var g) ? g : Guid.Empty)
                .Where(g => g != Guid.Empty).Distinct();

    /// <summary>Personnes à prévenir : mentionnées, hors auteur, <see cref="MaxNotified"/> au plus.</summary>
    public static IReadOnlyList<Guid> ToNotify(string? text, Guid authorId) =>
        Parse(text).Where(id => id != authorId).Take(MaxNotified).ToList();

    /// <summary>Texte lisible : chaque jeton remplacé par « @Nom ».</summary>
    public static string ToPlainText(string? text) =>
        string.IsNullOrEmpty(text) ? "" : Token().Replace(text, m => "@" + m.Groups[1].Value);

    /// <summary>Extrait lisible pour une notification : <see cref="ExcerptLength"/> caractères, puis « … ».</summary>
    public static string Excerpt(string? text)
    {
        var plain = ToPlainText(text);
        return plain.Length > ExcerptLength ? plain[..ExcerptLength] + "…" : plain;
    }
}
