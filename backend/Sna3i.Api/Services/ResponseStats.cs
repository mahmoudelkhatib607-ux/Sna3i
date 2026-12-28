using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;

namespace Sna3i.Api.Services;

/// <summary>
/// Réactivité d'un artisan sur les 90 derniers jours : délai médian entre un message client
/// resté sans réponse et la réponse de l'artisan, et taux de réponse (sans réponse après 24 h = manqué).
/// </summary>
public static class ResponseStats
{
    public record Result(int Answered, int Missed, double? MedianMinutes)
    {
        public int Rate => Answered + Missed == 0 ? 0 : (int)Math.Round(100.0 * Answered / (Answered + Missed));
        /// <summary>Libellé public façon « Répond généralement en moins d'une heure » (au moins 3 échanges).</summary>
        public string? Label => Answered < 3 || MedianMinutes is null ? null
            : MedianMinutes <= 60 ? "Répond généralement en moins d'une heure"
            : MedianMinutes <= 180 ? "Répond généralement en quelques heures"
            : MedianMinutes <= 1440 ? "Répond généralement en un jour"
            : "Répond généralement en quelques jours";
        public bool Fast => Answered >= 3 && MedianMinutes <= 60 && Rate >= 80;
    }

    public static async Task<Result> ComputeAsync(AppDbContext db, Guid artisanId, int days = 90)
    {
        var since = DateTime.UtcNow.AddDays(-days);
        var rows = await db.Messages
            .Where(m => m.Conversation.ArtisanId == artisanId && m.SentAt >= since && m.AttachmentType != "call")
            .OrderBy(m => m.ConversationId).ThenBy(m => m.SentAt)
            .Select(m => new { m.ConversationId, m.SenderId, m.SentAt })
            .Take(20000)
            .ToListAsync();

        var delays = new List<double>();
        var missed = 0;
        var now = DateTime.UtcNow;
        foreach (var conv in rows.GroupBy(r => r.ConversationId))
        {
            DateTime? waitingSince = null;
            foreach (var m in conv)
            {
                if (m.SenderId != artisanId) waitingSince ??= m.SentAt;
                else if (waitingSince is { } w)
                {
                    var minutes = (m.SentAt - w).TotalMinutes;
                    if (minutes > 24 * 60) missed++; else delays.Add(minutes);
                    waitingSince = null;
                }
            }
            if (waitingSince is { } open && (now - open).TotalHours > 24) missed++;
        }

        double? median = null;
        if (delays.Count > 0)
        {
            delays.Sort();
            var mid = delays.Count / 2;
            median = delays.Count % 2 == 1 ? delays[mid] : (delays[mid - 1] + delays[mid]) / 2;
        }
        return new Result(delays.Count, missed, median);
    }
}
