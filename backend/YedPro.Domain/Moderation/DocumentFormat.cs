namespace YedPro.Domain.Moderation;

/// <summary>Format accepté pour une pièce justificative, reconnu à ses premiers octets (jamais à l'extension).</summary>
public sealed record DocumentFormat
{
    /// <summary>Nombre d'octets à lire au début du fichier pour reconnaître son format.</summary>
    public const int HeaderLength = 12;

    public static readonly DocumentFormat Jpeg = new(".jpg", "image/jpeg");
    public static readonly DocumentFormat Png = new(".png", "image/png");
    public static readonly DocumentFormat Webp = new(".webp", "image/webp");
    public static readonly DocumentFormat Pdf = new(".pdf", "application/pdf");

    private DocumentFormat(string extension, string contentType) => (Extension, ContentType) = (extension, contentType);

    public string Extension { get; }
    public string ContentType { get; }

    /// <summary>Format réel du fichier, ou null s'il n'est pas accepté.</summary>
    public static DocumentFormat? Detect(ReadOnlySpan<byte> header)
    {
        if (header.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF })) return Jpeg;
        if (header.Length >= 8 && header[0] == 0x89 && header[1..4].SequenceEqual("PNG"u8)) return Png;
        if (header.Length >= 12 && header.StartsWith("RIFF"u8) && header[8..12].SequenceEqual("WEBP"u8)) return Webp;
        return header.StartsWith("%PDF-"u8) ? Pdf : null;
    }
}
