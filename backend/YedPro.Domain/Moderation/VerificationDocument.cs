namespace YedPro.Domain.Moderation;

/// <summary>
/// Pièce justificative (CIN, patente). Le fichier est stocké dans App_Data (jamais servi
/// en statique) et n'est lisible que par son propriétaire et les administrateurs.
/// Déposée en attente, elle est ensuite validée ou refusée par un administrateur.
/// </summary>
public sealed class VerificationDocument : AggregateRoot<Guid>
{
    public const long MaxBytes = 8 * 1024 * 1024;
    public const int MaxPerUser = 8;
    private const int MaxNameLength = 200;

    private VerificationDocument() { } // EF Core

    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public DocumentType Type { get; private set; }
    public string StoredName { get; private set; } = string.Empty;
    public string OriginalName { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long Size { get; private set; }
    public DocumentStatus Status { get; private set; } = DocumentStatus.Pending;
    public string? ReviewNote { get; private set; }
    public DateTime UploadedAt { get; private set; }
    public DateTime? ReviewedAt { get; private set; }

    /// <summary>
    /// Le fichier peut-il être déposé ? Dans l'ordre : taille, type de pièce, format réel.
    /// Renvoie le format reconnu aux premiers octets.
    /// </summary>
    public static Result<DocumentFormat> CheckFile(DocumentType type, long size, ReadOnlySpan<byte> header)
    {
        if (size > MaxBytes) return VerificationErrors.FileTooLarge;
        if (!Enum.IsDefined(type)) return VerificationErrors.UnknownType;
        return DocumentFormat.Detect(header) is { } format ? format : VerificationErrors.UnsupportedFormat;
    }

    /// <summary>
    /// Une nouvelle pièce remplace celles du même type non validées (<paramref name="replacedCount"/>) :
    /// seules les autres comptent dans la limite par personne.
    /// </summary>
    public static Result CheckQuota(int currentCount, int replacedCount) =>
        currentCount - replacedCount >= MaxPerUser ? VerificationErrors.TooManyDocuments : Result.Success();

    public static VerificationDocument Submit(Guid userId, DocumentType type, string storedName, string originalName,
        DocumentFormat format, long size, DateTime nowUtc) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Type = type,
        StoredName = storedName,
        OriginalName = originalName.Length > MaxNameLength ? originalName[..MaxNameLength] : originalName,
        ContentType = format.ContentType,
        Size = size,
        UploadedAt = nowUtc
    };

    /// <summary>Lisible par son propriétaire et par les administrateurs.</summary>
    public bool CanBeReadBy(Guid userId, bool isAdmin) => isAdmin || UserId == userId;

    /// <summary>Le propriétaire retire sa pièce, sauf si elle est déjà validée.</summary>
    public Result CheckRemoval() =>
        Status == DocumentStatus.Approved ? VerificationErrors.ApprovedCannotBeRemoved : Result.Success();

    /// <summary>Un administrateur valide la pièce (sans effet si elle n'est plus en attente).</summary>
    public void Approve(DateTime nowUtc)
    {
        if (Status != DocumentStatus.Pending) return;
        Status = DocumentStatus.Approved;
        ReviewedAt = nowUtc;
    }

    /// <summary>Un administrateur refuse la pièce avec un motif (sans effet si elle n'est plus en attente).</summary>
    public void Reject(VerificationRejectionNote note, DateTime nowUtc)
    {
        if (Status != DocumentStatus.Pending) return;
        Status = DocumentStatus.Rejected;
        ReviewNote = note.Value;
        ReviewedAt = nowUtc;
    }
}
