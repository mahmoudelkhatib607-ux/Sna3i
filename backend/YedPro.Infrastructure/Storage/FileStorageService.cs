namespace YedPro.Infrastructure.Storage;

public class FileStorageService
{
    private static readonly HashSet<string> AllowedImages = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };
    private static readonly HashSet<string> AllowedVideos = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp4", ".webm", ".mov", ".m4v", ".ogg"
    };
    private static readonly HashSet<string> AllowedAudio = new(StringComparer.OrdinalIgnoreCase)
    {
        ".webm", ".ogg", ".oga", ".mp3", ".m4a", ".wav", ".aac"
    };

    private const long MaxImageBytes = 5 * 1024 * 1024;    // 5 Mo
    private const long MaxVideoBytes = 50 * 1024 * 1024;   // 50 Mo
    private const long MaxAudioBytes = 15 * 1024 * 1024;   // 15 Mo

    private readonly string _root;
    private readonly IHttpContextAccessor _http;

    public FileStorageService(IWebHostEnvironment env, IHttpContextAccessor http)
    {
        _root = Path.Combine(env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot"), "uploads");
        Directory.CreateDirectory(_root);
        _http = http;
    }

    public async Task<string> SaveAsync(IFormFile file, CancellationToken ct = default)
    {
        if (file.Length <= 0)
            throw new InvalidOperationException("Fichier vide.");

        var ext = Path.GetExtension(file.FileName);
        var ctHeader = file.ContentType ?? "";

        // Le type est déterminé par le content-type (lève l'ambiguïté .webm audio/vidéo).
        var isImage = ctHeader.StartsWith("image/", StringComparison.OrdinalIgnoreCase);
        var isVideo = ctHeader.StartsWith("video/", StringComparison.OrdinalIgnoreCase);
        var isAudio = ctHeader.StartsWith("audio/", StringComparison.OrdinalIgnoreCase);
        if (!isImage && !isVideo && !isAudio)
            throw new InvalidOperationException("Type non autorisé (image, vidéo ou audio).");

        var allowedForKind = isImage ? AllowedImages : isVideo ? AllowedVideos : AllowedAudio;
        if (string.IsNullOrEmpty(ext) || !allowedForKind.Contains(ext))
            throw new InvalidOperationException($"Extension non autorisée pour ce type ({ext}).");

        var max = isVideo ? MaxVideoBytes : isAudio ? MaxAudioBytes : MaxImageBytes;
        if (file.Length > max)
            throw new InvalidOperationException(isVideo
                ? "Vidéo trop volumineuse (max 50 Mo)."
                : isAudio ? "Audio trop volumineux (max 15 Mo)." : "Image trop volumineuse (max 5 Mo).");

        var now = DateTime.UtcNow;
        var folder = Path.Combine(_root, now.ToString("yyyy"), now.ToString("MM"));
        Directory.CreateDirectory(folder);

        var name = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(folder, name);

        await using (var stream = File.Create(fullPath))
            await file.CopyToAsync(stream, ct);

        var relative = $"/uploads/{now:yyyy}/{now:MM}/{name}";
        return ToAbsoluteUrl(relative);
    }

    public async Task<IReadOnlyList<string>> SaveManyAsync(IEnumerable<IFormFile> files, CancellationToken ct = default)
    {
        var urls = new List<string>();
        foreach (var f in files)
            urls.Add(await SaveAsync(f, ct));
        return urls;
    }

    private string ToAbsoluteUrl(string relative)
    {
        var req = _http.HttpContext?.Request;
        if (req is null) return relative;
        return $"{req.Scheme}://{req.Host}{relative}";
    }
}
