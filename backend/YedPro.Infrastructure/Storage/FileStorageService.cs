using System.Text.RegularExpressions;

namespace YedPro.Infrastructure.Storage;

/// <summary>Photos, vidéos et sons publics, dans wwwroot/uploads/aaaa/mm sous un nom unique.</summary>
public partial class FileStorageService : IUploadedMedia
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
    private static readonly HashSet<string> Movies = new(StringComparer.OrdinalIgnoreCase) { ".mp4", ".mov", ".m4v", ".m4a" };

    private const long MaxImageBytes = 5 * 1024 * 1024;    // 5 Mo
    private const long MaxVideoBytes = 50 * 1024 * 1024;   // 50 Mo
    private const long MaxAudioBytes = 15 * 1024 * 1024;   // 15 Mo

    private readonly string _root;
    private readonly string? _site;
    private readonly IHttpContextAccessor _http;

    public FileStorageService(IWebHostEnvironment env, IHttpContextAccessor http, IConfiguration config)
    {
        _root = Path.Combine(env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot"), "uploads");
        Directory.CreateDirectory(_root);
        _http = http;
        // Site et API à la même adresse : elle vient du réglage, jamais du nom annoncé par le visiteur (en-tête Host falsifiable).
        _site = config.GetValue("App:SingleHost", false) ? config["App:FrontendUrl"]?.TrimEnd('/') : null;
    }

    public async Task<string> SaveAsync(IFormFile file, CancellationToken ct = default)
    {
        if (file.Length <= 0)
            throw new InvalidOperationException("Fichier vide.");

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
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

        await using var content = file.OpenReadStream();
        ext = await RealExtensionAsync(content, ext, allowedForKind, ct)
              ?? throw new InvalidOperationException(UnreadableFile);

        byte[]? image = null;
        if (isImage)
        {
            using var memory = new MemoryStream((int)file.Length);
            await content.CopyToAsync(memory, ct);
            image = MediaSanitizer.CleanImage(ext, memory.ToArray()) ?? throw new InvalidOperationException(UnreadableFile);
        }

        var now = DateTime.UtcNow;
        var folder = Path.Combine(_root, now.ToString("yyyy"), now.ToString("MM"));
        Directory.CreateDirectory(folder);
        var name = $"{Guid.NewGuid():N}{ext}";

        await using (var stream = new FileStream(Path.Combine(folder, name), FileMode.CreateNew, FileAccess.ReadWrite))
        {
            if (image is not null) await stream.WriteAsync(image, ct);
            else await content.CopyToAsync(stream, ct);
            if (Movies.Contains(ext)) await MediaSanitizer.CleanMovieAsync(stream, ct);
        }
        return ToAbsoluteUrl($"/uploads/{now:yyyy}/{now:MM}/{name}");
    }

    public async Task<IReadOnlyList<string>> SaveManyAsync(IEnumerable<IFormFile> files, CancellationToken ct = default)
    {
        var urls = new List<string>();
        foreach (var f in files)
            urls.Add(await SaveAsync(f, ct));
        return urls;
    }

    public string? Canonical(string? url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https")) return null;
        var path = uri.AbsolutePath;
        // Nom créé par SaveAsync, et fichier bien présent : une adresse inventée ou un autre site ne passent pas.
        return UploadPath().IsMatch(path) && File.Exists(Path.Combine(_root, path["/uploads/".Length..])) ? ToAbsoluteUrl(path) : null;
    }

    public const string UnreadableFile = "Ce fichier est abîmé ou n'est pas du type annoncé.";

    [GeneratedRegex(@"^/uploads/\d{4}/\d{2}/[0-9a-f]{32}\.[a-z0-9]{3,4}$")]
    private static partial Regex UploadPath();

    /// <summary>
    /// Extension qui correspond au contenu, parmi celles permises ; null si aucune. Une photo WebP enregistrée sous un nom en
    /// « .jpg » (fréquent sur téléphone) reste acceptée, sous sa vraie extension.
    /// </summary>
    private static async Task<string?> RealExtensionAsync(Stream content, string announced, HashSet<string> allowed, CancellationToken ct)
    {
        var head = new byte[16];
        var read = await content.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, ct);
        content.Position = 0;
        return allowed.Prepend(announced).FirstOrDefault(e => MediaSanitizer.Matches(e, head.AsSpan(0, read)));
    }

    private string ToAbsoluteUrl(string relative)
    {
        if (!string.IsNullOrEmpty(_site)) return _site + relative;
        var req = _http.HttpContext?.Request;
        return req is null ? relative : $"{req.Scheme}://{req.Host}{relative}";
    }
}
