namespace YedPro.Domain.Artisans;

/// <summary>Message d'une conversation de l'artisan (appels exclus), pour mesurer sa réactivité.</summary>
public readonly record struct ExchangedMessage(Guid ConversationId, Guid SenderId, DateTime SentAt);

/// <summary>
/// Réactivité d'un artisan : délai médian entre un message client resté sans réponse et la réponse
/// de l'artisan, et taux de réponse (sans réponse après 24 h = manqué).
/// </summary>
public sealed record ResponseTime(int Answered, int Missed, double? MedianMinutes)
{
    /// <summary>Période observée (jours).</summary>
    public const int WindowDays = 90;

    /// <summary>Au-delà de 24 h, un message client compte comme manqué.</summary>
    private const double MissedAfterMinutes = 24 * 60;

    public int Rate => Answered + Missed == 0 ? 0 : (int)Math.Round(100.0 * Answered / (Answered + Missed));

    /// <summary>Libellé public façon « Répond généralement en moins d'une heure » (au moins 3 échanges).</summary>
    public string? Label => Answered < 3 || MedianMinutes is null ? null
        : MedianMinutes <= 60 ? "Répond généralement en moins d'une heure"
        : MedianMinutes <= 180 ? "Répond généralement en quelques heures"
        : MedianMinutes <= 1440 ? "Répond généralement en un jour"
        : "Répond généralement en quelques jours";

    /// <summary>Badge « répond vite » : au moins 3 réponses, médiane d'une heure au plus, 80 % de réponses.</summary>
    public bool Fast => Answered >= 3 && MedianMinutes <= 60 && Rate >= 80;

    /// <summary>
    /// Mesure à partir des messages triés par conversation puis par date d'envoi. Dans chaque conversation,
    /// le premier message client sans réponse ouvre l'attente ; la réponse suivante de l'artisan la ferme.
    /// Une attente encore ouverte depuis plus de 24 h compte comme manquée.
    /// </summary>
    public static ResponseTime Measure(IEnumerable<ExchangedMessage> messages, Guid artisanId, DateTime nowUtc)
    {
        var delays = new List<double>();
        var missed = 0;
        foreach (var conversation in messages.GroupBy(m => m.ConversationId))
        {
            DateTime? waitingSince = null;
            foreach (var m in conversation)
            {
                if (m.SenderId != artisanId) waitingSince ??= m.SentAt;
                else if (waitingSince is { } w)
                {
                    var minutes = (m.SentAt - w).TotalMinutes;
                    if (minutes > MissedAfterMinutes) missed++; else delays.Add(minutes);
                    waitingSince = null;
                }
            }
            if (waitingSince is { } open && (nowUtc - open).TotalHours > 24) missed++;
        }

        double? median = null;
        if (delays.Count > 0)
        {
            delays.Sort();
            var mid = delays.Count / 2;
            median = delays.Count % 2 == 1 ? delays[mid] : (delays[mid - 1] + delays[mid]) / 2;
        }
        return new ResponseTime(delays.Count, missed, median);
    }
}
