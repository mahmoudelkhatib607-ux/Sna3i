namespace YedPro.Domain.Moderation;

public enum BannedWordKind
{
    Insult = 0,
    Scam = 1
}

/// <summary>
/// Mot ou expression surveillé : un contenu publié qui le contient est signalé tout seul à l'administration. Rien n'est
/// supprimé automatiquement.
/// </summary>
public sealed class BannedWord
{
    public const int MaxLength = 60;

    private BannedWord() { } // EF Core

    public int Id { get; private set; }
    public string Text { get; private set; } = string.Empty;
    /// <summary>Forme comparée aux textes (voir <see cref="PlainWords"/>) ; unique.</summary>
    public string Plain { get; private set; } = string.Empty;
    public BannedWordKind Kind { get; private set; }
    public DateTime CreatedAt { get; private set; }

    public static Result<BannedWord> Create(string? text, BannedWordKind kind, DateTime nowUtc)
    {
        text = text?.Trim() ?? "";
        var plain = PlainWords.Of(text);
        if (plain.Length < 3) return BannedWordErrors.TooShort;
        if (text.Length > MaxLength || plain.Length > MaxLength) return BannedWordErrors.TooLong;
        if (!Enum.IsDefined(kind)) return BannedWordErrors.UnknownKind;
        return new BannedWord { Text = text, Plain = plain, Kind = kind, CreatedAt = nowUtc };
    }
}

public static class BannedWordErrors
{
    public static readonly Error TooShort = Error.Validation("Écrivez au moins 3 lettres.");
    public static readonly Error TooLong = Error.Validation("Ce texte est trop long.");
    public static readonly Error UnknownKind = Error.Validation("Type inconnu.");
    public static readonly Error AlreadyThere = Error.Conflict("Ce mot est déjà dans la liste.");
}
