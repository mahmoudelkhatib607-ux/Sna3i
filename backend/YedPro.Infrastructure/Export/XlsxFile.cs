using System.Globalization;
using System.IO.Compression;
using System.Security;
using System.Text;

namespace YedPro.Infrastructure.Export;

/// <summary>
/// Fichier Excel d'une feuille : titres en gras et figés, filtres, dates et nombres reconnus comme tels. Les textes sont
/// écrits comme des textes : un nom qui commence par « = » n'est jamais calculé.
/// </summary>
internal static class XlsxFile
{
    private const string Main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string Rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private const string Package = "http://schemas.openxmlformats.org/package/2006";
    private const string Head = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>";

    /// <param name="columns">Titre et largeur (en caractères).</param>
    /// <param name="rows">Cellules : texte, nombre, date (UTC, écrite à l'heure de Tunis) ou null.</param>
    public static byte[] Create(string sheet, IReadOnlyList<(string Title, int Width)> columns, IEnumerable<object?[]> rows)
    {
        using var file = new MemoryStream();
        using (var zip = new ZipArchive(file, ZipArchiveMode.Create, leaveOpen: true))
        {
            Add(zip, "[Content_Types].xml", $"<Types xmlns=\"{Package}/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                + "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
                + "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                + "<Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/></Types>");
            Add(zip, "_rels/.rels", $"<Relationships xmlns=\"{Package}/relationships\"><Relationship Id=\"rId1\" Type=\"{Rel}/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
            Add(zip, "xl/workbook.xml", $"<workbook xmlns=\"{Main}\" xmlns:r=\"{Rel}\"><sheets><sheet name=\"{Text(sheet)}\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
            Add(zip, "xl/_rels/workbook.xml.rels", $"<Relationships xmlns=\"{Package}/relationships\"><Relationship Id=\"rId1\" Type=\"{Rel}/worksheet\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"rId2\" Type=\"{Rel}/styles\" Target=\"styles.xml\"/></Relationships>");
            // Styles : 0 normal, 1 titre, 2 date, 3 montant.
            Add(zip, "xl/styles.xml", $"<styleSheet xmlns=\"{Main}\"><numFmts count=\"1\"><numFmt numFmtId=\"164\" formatCode=\"dd/mm/yyyy hh:mm\"/></numFmts>"
                + "<fonts count=\"2\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font></fonts>"
                + "<fills count=\"3\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFE7F3FF\"/></patternFill></fill></fills>"
                + "<borders count=\"1\"><border/></borders><cellStyleXfs count=\"1\"><xf/></cellStyleXfs>"
                + "<cellXfs count=\"4\"><xf/><xf fontId=\"1\" fillId=\"2\" applyFont=\"1\" applyFill=\"1\"/><xf numFmtId=\"164\" applyNumberFormat=\"1\"/><xf numFmtId=\"4\" applyNumberFormat=\"1\"/></cellXfs></styleSheet>");
            Sheet(zip, columns, rows);
        }
        return file.ToArray();
    }

    private static void Sheet(ZipArchive zip, IReadOnlyList<(string Title, int Width)> columns, IEnumerable<object?[]> rows)
    {
        using var w = new StreamWriter(zip.CreateEntry("xl/worksheets/sheet1.xml").Open(), new UTF8Encoding(false));
        w.Write($"{Head}<worksheet xmlns=\"{Main}\"><sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews><cols>");
        for (var i = 0; i < columns.Count; i++) w.Write($"<col min=\"{i + 1}\" max=\"{i + 1}\" width=\"{columns[i].Width}\" customWidth=\"1\"/>");
        w.Write("</cols><sheetData><row>");
        foreach (var (title, _) in columns) w.Write($"<c s=\"1\" t=\"inlineStr\"><is><t>{Text(title)}</t></is></c>");
        w.Write("</row>");
        var count = 1;
        foreach (var row in rows)
        {
            count++;
            w.Write("<row>");
            foreach (var cell in row) w.Write(Cell(cell));
            w.Write("</row>");
        }
        w.Write($"</sheetData><autoFilter ref=\"A1:{(char)('A' + columns.Count - 1)}{count}\"/></worksheet>");
    }

    private static string Cell(object? value) => value switch
    {
        null or "" => "<c/>",
        DateTime d => $"<c s=\"2\"><v>{TunisTime.ToLocal(d).ToOADate().ToString(CultureInfo.InvariantCulture)}</v></c>",
        decimal m => $"<c s=\"3\"><v>{m.ToString(CultureInfo.InvariantCulture)}</v></c>",
        int or double => $"<c><v>{Convert.ToString(value, CultureInfo.InvariantCulture)}</v></c>",
        bool b => Cell(b ? "Oui" : "Non"),
        _ => $"<c t=\"inlineStr\"><is><t xml:space=\"preserve\">{Text(value.ToString()!)}</t></is></c>"
    };

    /// <summary>Sans les caractères que le XML refuse.</summary>
    private static string Text(string text) =>
        SecurityElement.Escape(new string(text.Where(c => c is '\t' or '\n' or '\r' || (c >= ' ' && c is not ('\uFFFE' or '\uFFFF') && !char.IsSurrogate(c))).ToArray()));

    private static void Add(ZipArchive zip, string path, string content)
    {
        using var w = new StreamWriter(zip.CreateEntry(path).Open(), new UTF8Encoding(false));
        w.Write(Head + content);
    }
}
