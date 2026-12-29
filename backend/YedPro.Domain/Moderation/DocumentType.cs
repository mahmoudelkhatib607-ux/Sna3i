namespace YedPro.Domain.Moderation;

/// <summary>Pièces justificatives de vérification (stockées hors du dossier public).</summary>
public enum DocumentType
{
    CinFront = 0,  // CIN recto
    CinBack = 1,   // CIN verso
    Patente = 2,   // patente / registre
    Other = 3
}
