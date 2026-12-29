using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace YedPro.Domain.Social;

/// <summary>
/// #hashtags d'un texte : lettres (français, arabe…), chiffres et « _ », avec au moins une lettre (« #3 » n'en est pas un).
/// Le « # » d'une adresse web n'en ouvre pas. Règles pures, reprises par <c>rich-text.component.ts</c> côté front.
/// </summary>
public static partial class Hashtags
{
    /// <summary>Au plus 30 hashtags retenus par publication.</summary>
    public const int MaxPerPost = 30;

    /// <summary>Un mot plus long n'est pas un hashtag.</summary>
    public const int MaxLength = 50;

    [GeneratedRegex(@"(?<![\p{L}\p{M}\p{N}_/&#])#([\p{L}\p{M}\p{N}_]+)")]
    private static partial Regex Token();

    [GeneratedRegex(@"^[\p{L}\p{M}\p{N}_]+$")]
    private static partial Regex Word();

    /// <summary>Hashtags du texte, sans doublon (« #Rénovation » = « #renovation »), dans l'ordre du texte.</summary>
    public static IReadOnlyList<Hashtag> Parse(string? text)
    {
        if (string.IsNullOrEmpty(text)) return [];
        var found = new List<Hashtag>();
        foreach (Match m in Token().Matches(Mentions.ToPlainText(text)))
        {
            var label = m.Groups[1].Value;
            if (Normalize(label) is not { } tag || found.Any(h => h.Tag == tag)) continue;
            found.Add(new Hashtag(tag, label));
            if (found.Count == MaxPerPost) break;
        }
        return found;
    }

    /// <summary>
    /// Forme de comparaison (minuscules, sans accents ni voyelles arabes, « # » de tête accepté),
    /// ou null si ce n'est pas un hashtag valable.
    /// </summary>
    public static string? Normalize(string? value)
    {
        var word = (value ?? "").Trim().TrimStart('#');
        if (word.Length is 0 or > MaxLength || !Word().IsMatch(word) || !word.Any(char.IsLetter)) return null;

        var folded = new StringBuilder(word.Length);
        foreach (var c in word.Normalize(NormalizationForm.FormD))
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                folded.Append(char.ToLowerInvariant(c));
        var tag = folded.ToString().Normalize(NormalizationForm.FormC);
        return tag.Length > MaxLength ? null : tag;
    }
}

/// <summary>Un hashtag : forme de comparaison (<paramref name="Tag"/>) et forme écrite par l'auteur (<paramref name="Label"/>), sans « # ».</summary>
public sealed record Hashtag(string Tag, string Label);
