using System.Buffers.Binary;
using System.Text;

namespace YedPro.Infrastructure.Storage;

/// <summary>
/// Contrôle et nettoyage des fichiers envoyés. Le contenu doit être celui annoncé par l'extension (les premiers octets sont
/// lus, le nom ne suffit pas), et les informations cachées sont retirées : position GPS, modèle du téléphone, dates.
/// L'image elle-même n'est pas recompressée ; seule l'orientation d'une photo est conservée, sinon elle s'afficherait couchée.
/// </summary>
public static class MediaSanitizer
{
    private static readonly byte[] PngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    private static readonly string[] PngPrivateChunks = ["eXIf", "tEXt", "zTXt", "iTXt", "tIME"];
    private static readonly string[] MovieContainers = ["moov", "trak", "mdia"];

    /// <summary>Les premiers octets correspondent-ils à l'extension ? (16 octets suffisent.)</summary>
    public static bool Matches(string extension, ReadOnlySpan<byte> head) => extension.ToLowerInvariant() switch
    {
        ".jpg" or ".jpeg" => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]),
        ".png" => head.StartsWith(PngSignature),
        ".gif" => head.StartsWith("GIF87a"u8) || head.StartsWith("GIF89a"u8),
        ".webp" => IsRiff(head, "WEBP"u8),
        ".wav" => IsRiff(head, "WAVE"u8),
        ".mp4" or ".m4v" or ".mov" or ".m4a" => IsMovie(head),
        ".webm" => head.StartsWith((ReadOnlySpan<byte>)[0x1A, 0x45, 0xDF, 0xA3]),
        ".ogg" or ".oga" => head.StartsWith("OggS"u8),
        ".mp3" => head.StartsWith("ID3"u8) || (head.Length > 1 && head[0] == 0xFF && (head[1] & 0xE0) == 0xE0),
        ".aac" => head.StartsWith("ID3"u8) || (head.Length > 1 && head[0] == 0xFF && (head[1] & 0xF6) == 0xF0),
        _ => false
    };

    /// <summary>L'image sans ses informations cachées ; null si le fichier est abîmé.</summary>
    public static byte[]? CleanImage(string extension, byte[] file)
    {
        try
        {
            return extension.ToLowerInvariant() switch
            {
                ".jpg" or ".jpeg" => CleanJpeg(file),
                ".png" => CleanPng(file),
                ".webp" => CleanWebp(file),
                _ => file
            };
        }
        catch (Exception ex) when (ex is ArgumentOutOfRangeException or IndexOutOfRangeException or OverflowException)
        {
            return null; // longueur annoncée au-delà de la fin du fichier
        }
    }

    /// <summary>
    /// Vidéo de téléphone (MP4, MOV) : les boîtes d'informations (« udta », « meta ») deviennent des boîtes vides de même taille.
    /// Rien ne se déplace dans le fichier, donc la vidéo reste lisible.
    /// </summary>
    public static async Task CleanMovieAsync(Stream file, CancellationToken ct = default) =>
        await CleanBoxesAsync(file, 0, file.Length, depth: 0, ct);

    private static bool IsRiff(ReadOnlySpan<byte> head, ReadOnlySpan<byte> kind) =>
        head.Length >= 12 && head.StartsWith("RIFF"u8) && head.Slice(8, 4).SequenceEqual(kind);

    private static bool IsMovie(ReadOnlySpan<byte> head) =>
        head.Length >= 8 && Encoding.ASCII.GetString(head.Slice(4, 4)) is "ftyp" or "moov" or "mdat" or "wide" or "free" or "skip";

    // ---------------- JPEG ----------------

    private static byte[]? CleanJpeg(byte[] file)
    {
        using var output = new MemoryStream(file.Length);
        output.Write(file, 0, 2);
        var i = 2;
        while (true)
        {
            if (file[i] != 0xFF) return null;
            while (file[i + 1] == 0xFF) i++; // octets de remplissage
            var marker = file[i + 1];
            // Fin de l'image : ce qui suit (vignette, photo animée) peut contenir sa propre position.
            if (marker == 0xD9) { output.Write(file, i, 2); return output.ToArray(); }

            var length = 2 + BinaryPrimitives.ReadUInt16BigEndian(file.AsSpan(i + 2, 2));
            var segment = file.AsSpan(i, length);
            if (marker == 0xE1 && Orientation(segment) is { } orientation) output.Write(OrientationOnly(orientation));
            else if (IsNeeded(marker, segment)) output.Write(segment);
            i += length;
            if (marker != 0xDA) continue;

            // Données de l'image, jusqu'au prochain vrai marqueur.
            var start = i;
            while (i + 1 < file.Length && !(file[i] == 0xFF && file[i + 1] is not (0x00 or (>= 0xD0 and <= 0xD7) or 0xFF))) i++;
            // Photo coupée avant sa fin : les navigateurs l'affichent quand même.
            if (i + 1 >= file.Length) { output.Write(file, start, file.Length - start); return output.ToArray(); }
            output.Write(file, start, i - start);
        }
    }

    /// <summary>Les blocs d'information (APP1 à APP15, commentaires) partent, sauf ceux qui décrivent les couleurs.</summary>
    private static bool IsNeeded(byte marker, ReadOnlySpan<byte> segment) => marker switch
    {
        0xE0 or 0xEE => true, // JFIF, Adobe
        0xE2 => segment[4..].StartsWith("ICC_PROFILE\0"u8),
        >= 0xE1 and <= 0xEF or 0xFE => false,
        _ => true
    };

    /// <summary>Orientation enregistrée par l'appareil (2 à 8), sinon null.</summary>
    private static ushort? Orientation(ReadOnlySpan<byte> segment)
    {
        if (segment.Length < 18 || !segment[4..].StartsWith("Exif\0\0"u8)) return null;
        var tiff = segment[10..];
        var little = tiff[0] == 'I';
        ushort Short(ReadOnlySpan<byte> at) => little ? BinaryPrimitives.ReadUInt16LittleEndian(at) : BinaryPrimitives.ReadUInt16BigEndian(at);
        var offset = little ? BinaryPrimitives.ReadUInt32LittleEndian(tiff[4..]) : BinaryPrimitives.ReadUInt32BigEndian(tiff[4..]);
        if (offset + 2 > tiff.Length) return null;
        var directory = tiff[(int)offset..];
        var count = Short(directory);
        for (var n = 0; n < count && 2 + (n + 1) * 12 <= directory.Length; n++)
        {
            var entry = directory.Slice(2 + n * 12, 12);
            if (Short(entry) == 0x0112) return Short(entry[8..]) is >= 2 and <= 8 and var value ? value : null;
        }
        return null;
    }

    private static byte[] OrientationOnly(ushort value) =>
    [
        0xFF, 0xE1, 0x00, 0x22, .. "Exif\0\0"u8,
        .. "MM"u8, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, // en-tête TIFF
        0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, (byte)(value >> 8), (byte)value, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00
    ];

    // ---------------- PNG et WebP ----------------

    private static byte[]? CleanPng(byte[] file)
    {
        using var output = new MemoryStream(file.Length);
        output.Write(PngSignature);
        for (var i = PngSignature.Length; i < file.Length;)
        {
            var length = checked((int)BinaryPrimitives.ReadUInt32BigEndian(file.AsSpan(i, 4)) + 12);
            var chunk = file.AsSpan(i, length);
            var kind = Encoding.ASCII.GetString(chunk.Slice(4, 4));
            if (!PngPrivateChunks.Contains(kind)) output.Write(chunk);
            if (kind == "IEND") return output.ToArray();
            i += length;
        }
        return null; // pas de fin
    }

    private static byte[] CleanWebp(byte[] file)
    {
        using var output = new MemoryStream(file.Length);
        output.Write(file, 0, 12);
        for (var i = 12; i + 8 <= file.Length;)
        {
            var size = checked((int)BinaryPrimitives.ReadUInt32LittleEndian(file.AsSpan(i + 4, 4)));
            var kind = Encoding.ASCII.GetString(file, i, 4);
            var chunk = file.AsSpan(i, 8 + size).ToArray();
            if (kind == "VP8X") chunk[8] &= unchecked((byte)~0x0C); // n'annonce plus d'EXIF ni de XMP
            if (kind is not ("EXIF" or "XMP "))
            {
                output.Write(chunk);
                if (size % 2 == 1) output.WriteByte(0);
            }
            i += 8 + size + size % 2;
        }
        var cleaned = output.ToArray();
        BinaryPrimitives.WriteUInt32LittleEndian(cleaned.AsSpan(4), (uint)(cleaned.Length - 8));
        return cleaned;
    }

    // ---------------- MP4 et MOV ----------------

    private static async Task CleanBoxesAsync(Stream file, long start, long end, int depth, CancellationToken ct)
    {
        var header = new byte[16];
        for (var at = start; at + 8 <= end;)
        {
            file.Position = at;
            await file.ReadExactlyAsync(header.AsMemory(0, 8), ct);
            long size = BinaryPrimitives.ReadUInt32BigEndian(header);
            var kind = Encoding.ASCII.GetString(header, 4, 4);
            var content = at + 8;
            if (size == 1 && at + 16 <= end)
            {
                await file.ReadExactlyAsync(header.AsMemory(8, 8), ct);
                size = BinaryPrimitives.ReadInt64BigEndian(header.AsSpan(8));
                content += 8;
            }
            else if (size == 0) size = end - at; // jusqu'à la fin
            if (size < content - at || size > end - at) return; // boîte abîmée : on n'écrit rien

            if (kind is "udta" or "meta" || (depth == 0 && kind == "uuid"))
            {
                file.Position = at + 4;
                await file.WriteAsync("free"u8.ToArray(), ct);
                await EraseAsync(file, content, at + size, ct);
            }
            else if (depth < MovieContainers.Length && MovieContainers.Contains(kind)) await CleanBoxesAsync(file, content, at + size, depth + 1, ct);
            at += size;
        }
    }

    private static async Task EraseAsync(Stream file, long from, long to, CancellationToken ct)
    {
        var zeros = new byte[8192];
        file.Position = from;
        for (var left = to - from; left > 0; left -= zeros.Length)
            await file.WriteAsync(zeros.AsMemory(0, (int)Math.Min(left, zeros.Length)), ct);
    }
}
