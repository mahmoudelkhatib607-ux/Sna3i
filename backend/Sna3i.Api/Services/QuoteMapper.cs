using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;

namespace Sna3i.Api.Services;

public static class QuoteMapper
{
    /// <summary>Devis → DTO avec sous-total HT, TVA, acompte et expiration calculés. Lignes chargées.</summary>
    public static QuoteDto ToDto(Quote q)
    {
        var sub = q.Lines.Sum(l => l.Amount);
        return new QuoteDto(q.Id, q.ConversationId, q.ArtisanId, q.Title, q.Status, q.Total, q.CreatedAt,
            q.Lines.OrderBy(l => l.SortOrder)
                .Select(l => new QuoteLineDto(l.Label, l.Amount) { Quantity = l.Quantity, Unit = l.Unit, UnitPrice = l.UnitPrice })
                .ToList())
        {
            Reference = q.Reference,
            SubTotal = sub,
            VatRate = q.VatRate,
            VatAmount = q.Total - sub,
            DepositPercent = q.DepositPercent,
            DepositAmount = Math.Round(q.Total * q.DepositPercent / 100m, 2),
            ValidUntil = q.ValidUntil,
            IsExpired = IsExpired(q),
            Notes = q.Notes,
            RespondedAt = q.RespondedAt,
            StartedAt = q.StartedAt,
            CompletedAt = q.CompletedAt,
            JobRequestId = q.JobRequestId
        };
    }

    public static bool IsExpired(Quote q) =>
        q.Status == QuoteStatus.Pending && q.ValidUntil is { } v && v < DateTime.UtcNow;
}
