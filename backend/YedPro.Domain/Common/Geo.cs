namespace YedPro.Domain.Common;

public static class Geo
{
    /// <summary>Distance orthodromique (formule de haversine), en km.</summary>
    public static double DistanceKm(double lat1, double lng1, double lat2, double lng2)
    {
        const double R = 6371;
        var dLat = ToRad(lat2 - lat1);
        var dLng = ToRad(lng2 - lng1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2)
                + Math.Cos(ToRad(lat1)) * Math.Cos(ToRad(lat2)) * Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
        return 2 * R * Math.Asin(Math.Min(1, Math.Sqrt(a)));
    }

    /// <summary>
    /// Position d'affichage sur la carte : centre de la ville décalé de 0,3 à 2,5 km de façon
    /// stable pour chaque artisan (les marqueurs ne se superposent pas et l'adresse n'est jamais révélée).
    /// </summary>
    public static (double lat, double lng) Jitter(Guid id, double lat, double lng)
    {
        var b = id.ToByteArray();
        var angle = (b[0] | b[1] << 8) / 65535.0 * 2 * Math.PI;
        var km = 0.3 + (b[2] | b[3] << 8) / 65535.0 * 2.2;
        var dLat = km / 111.0 * Math.Cos(angle);
        var dLng = km / (111.0 * Math.Cos(ToRad(lat))) * Math.Sin(angle);
        return (Math.Round(lat + dLat, 5), Math.Round(lng + dLng, 5));
    }

    private static double ToRad(double deg) => deg * Math.PI / 180;
}
