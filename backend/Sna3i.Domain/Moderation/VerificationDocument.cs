namespace Sna3i.Domain.Moderation;

/// <summary>
/// Pièce justificative (CIN, patente). Le fichier est stocké dans App_Data (jamais servi
/// en statique) et n'est lisible que par son propriétaire et les administrateurs.
/// </summary>
public class VerificationDocument
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;
    public DocumentType Type { get; set; }
    public string StoredName { get; set; } = string.Empty;
    public string OriginalName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long Size { get; set; }
    public DocumentStatus Status { get; set; } = DocumentStatus.Pending;
    public string? ReviewNote { get; set; }
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReviewedAt { get; set; }
}
