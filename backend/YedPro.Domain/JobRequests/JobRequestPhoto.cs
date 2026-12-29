namespace YedPro.Domain.JobRequests;

/// <summary>Photo jointe à une demande de travaux (dans l'ordre de saisie). N'existe qu'à l'intérieur de sa demande.</summary>
public sealed class JobRequestPhoto : Entity<Guid>
{
    private JobRequestPhoto() { } // EF Core

    public Guid JobRequestId { get; private set; }
    public JobRequest JobRequest { get; private set; } = null!;
    public string Url { get; private set; } = string.Empty;
    public int SortOrder { get; private set; }

    /// <summary>Seules les photos téléversées sur YedPro (URL http(s) absolue sous « /uploads/ ») sont acceptées.</summary>
    public static bool IsUploadUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == "https" || u.Scheme == "http")
        && u.AbsolutePath.StartsWith("/uploads/", StringComparison.Ordinal);

    internal static JobRequestPhoto Create(Guid jobRequestId, string url, int sortOrder) => new()
    {
        Id = Guid.NewGuid(),
        JobRequestId = jobRequestId,
        Url = url,
        SortOrder = sortOrder
    };
}
