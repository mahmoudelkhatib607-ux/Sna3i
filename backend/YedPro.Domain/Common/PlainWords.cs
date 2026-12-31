using System.Globalization;
using System.Text;

namespace YedPro.Domain.Common;

/// <summary>
/// Texte réduit à des mots simples, séparés par une espace : minuscules, sans accents ni voyelles arabes, lettres arabes
/// proches confondues (أ إ آ → ا, ة → ه, ى → ي). Sert à retrouver un mot quelle que soit la façon de l'écrire.
/// </summary>
public static class PlainWords
{
    public static string Of(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var words = new StringBuilder(text.Length);
        foreach (var c in text.Normalize(NormalizationForm.FormD))
        {
            if (c == '\u0640' || CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            if (char.IsLetterOrDigit(c)) words.Append(c switch { 'ة' => 'ه', 'ى' => 'ي', _ => char.ToLowerInvariant(c) });
            else if (words.Length > 0 && words[^1] != ' ') words.Append(' ');
        }
        return words.ToString().Trim();
    }

    /// <summary>L'expression figure en mots entiers (un « s » final est accepté). Les deux textes sont déjà réduits.</summary>
    public static bool Contains(string plainText, string plainExpression) =>
        plainExpression.Length > 0
        && ($" {plainText} ".Contains($" {plainExpression} ", StringComparison.Ordinal)
            || $" {plainText} ".Contains($" {plainExpression}s ", StringComparison.Ordinal));
}
