using System.Text.Json;

namespace YedPro.Application.Catalog;

/// <summary>Gouvernorat, avec son nom arabe.</summary>
public sealed record Governorate(string Name, string Ar);

/// <summary>Délégation (ou ville entière : Tunis, Sousse), avec son nom arabe et la position de son centre.</summary>
public sealed record Place(string Name, string Ar, string Governorate, double Lat, double Lng);

/// <summary>
/// Les 24 gouvernorats et leurs délégations (tunisia-places.json, embarqué). Sert à remplir la base et à traduire
/// les noms côté serveur ; le front en tire ses dictionnaires (frontend/scripts/places.mjs).
/// </summary>
public static class TunisianPlaces
{
    private sealed record Document(Governorate[] Governorates, Place[] Places);

    private static readonly Document Data = Load();
    private static readonly Dictionary<string, string> ArabicNames = BuildArabicNames();

    public static IReadOnlyList<Governorate> Governorates => Data.Governorates;
    public static IReadOnlyList<Place> Places => Data.Places;

    /// <summary>Nom arabe d'une délégation ou d'un gouvernorat (null si inconnu).</summary>
    public static string? ArabicName(string name) => ArabicNames.GetValueOrDefault(name);

    private static Document Load()
    {
        using var stream = typeof(TunisianPlaces).Assembly.GetManifestResourceStream("YedPro.Application.Catalog.tunisia-places.json")
                           ?? throw new InvalidOperationException("tunisia-places.json n'est pas embarqué dans YedPro.Application.");
        return JsonSerializer.Deserialize<Document>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))
               ?? throw new InvalidOperationException("tunisia-places.json est vide.");
    }

    private static Dictionary<string, string> BuildArabicNames()
    {
        var names = Data.Governorates.ToDictionary(g => g.Name, g => g.Ar);
        foreach (var p in Data.Places) names[p.Name] = p.Ar;
        return names;
    }
}
