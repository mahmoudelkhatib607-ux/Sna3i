using Microsoft.EntityFrameworkCore;

namespace YedPro.Infrastructure.Persistence.Queries;

/// <summary>
/// Réactivité d'un artisan sur les 90 derniers jours : délai médian entre un message client
/// resté sans réponse et la réponse de l'artisan, et taux de réponse (sans réponse après 24 h = manqué).
/// Le calcul est une règle du domaine (<see cref="ResponseTime"/>) ; ici, la lecture des messages.
/// </summary>
public static class ResponseStats
{
    public record Result(int Answered, int Missed, double? MedianMinutes)
    {
        private ResponseTime Measure => new(Answered, Missed, MedianMinutes);

        public int Rate => Measure.Rate;
        /// <summary>Libellé public façon « Répond généralement en moins d'une heure » (au moins 3 échanges).</summary>
        public string? Label => Measure.Label;
        public bool Fast => Measure.Fast;
    }

    public static async Task<Result> ComputeAsync(AppDbContext db, Guid artisanId, int days = 90)
    {
        var measure = await MeasureAsync(db, artisanId, DateTime.UtcNow, days);
        return new Result(measure.Answered, measure.Missed, measure.MedianMinutes);
    }

    /// <summary>Réactivité de l'artisan à l'instant <paramref name="nowUtc"/> (messages des <paramref name="days"/> derniers jours, appels exclus).</summary>
    public static async Task<ResponseTime> MeasureAsync(AppDbContext db, Guid artisanId, DateTime nowUtc,
        int days = ResponseTime.WindowDays, CancellationToken ct = default)
    {
        var since = nowUtc.AddDays(-days);
        var rows = await db.Messages
            .Where(m => m.Conversation.ArtisanId == artisanId && m.SentAt >= since && m.AttachmentType != "call")
            .OrderBy(m => m.ConversationId).ThenBy(m => m.SentAt)
            .Select(m => new { m.ConversationId, m.SenderId, m.SentAt })
            .Take(20000)
            .ToListAsync(ct);

        // Les messages restent dans l'ordre de la base (par conversation, puis par date).
        return ResponseTime.Measure(rows.Select(r => new ExchangedMessage(r.ConversationId, r.SenderId, r.SentAt)),
            artisanId, nowUtc);
    }
}
