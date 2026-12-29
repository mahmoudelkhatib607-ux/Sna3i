namespace YedPro.Domain.Moderation;

/// <summary>
/// Motif d'un refus de vérification, enregistré sur les pièces refusées et notifié à l'artisan.
/// Sans motif saisi, le motif par défaut (clé de traduction) est utilisé.
/// </summary>
public sealed record VerificationRejectionNote
{
    public const string Default = "Pièces illisibles ou incomplètes.";

    private VerificationRejectionNote(string value) => Value = value;

    public string Value { get; }

    public static VerificationRejectionNote From(string? note) =>
        new(string.IsNullOrWhiteSpace(note) ? Default : note.Trim());

    public override string ToString() => Value;
}
