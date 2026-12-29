namespace YedPro.Application.Quotes;

public static class QuoteMapper
{
    /// <summary>Devis → DTO avec sous-total HT, TVA, acompte et expiration calculés. Lignes chargées.</summary>
    public static QuoteDto ToDto(Quote q, DateTime nowUtc) =>
        new(q.Id, q.ConversationId, q.ArtisanId, q.Title, q.Status, q.Total, q.CreatedAt,
            q.Lines.OrderBy(l => l.SortOrder)
                .Select(l => new QuoteLineDto(l.Label, l.Amount) { Quantity = l.Quantity, Unit = l.Unit, UnitPrice = l.UnitPrice })
                .ToList())
        {
            Reference = q.Reference,
            SubTotal = q.SubTotal,
            VatRate = q.VatRate.Percent,
            VatAmount = q.VatAmount,
            DepositPercent = q.DepositPercent,
            DepositAmount = q.DepositAmount,
            ValidUntil = q.ValidUntil,
            IsExpired = q.IsExpired(nowUtc),
            Notes = q.Notes,
            RespondedAt = q.RespondedAt,
            StartedAt = q.StartedAt,
            CompletedAt = q.CompletedAt,
            JobRequestId = q.JobRequestId,
            Version = q.Version,
            RevisedAt = q.RevisedAt
        };

    public static QuoteRevisionDto ToDto(QuoteRevision r) =>
        new(r.Version, r.IssuedAt, r.Title, r.SubTotal, r.VatPercent, r.Total, r.DepositPercent, r.ValidUntil, r.Notes,
            r.Lines.Select(l => new QuoteLineDto(l.Label, l.Amount) { Quantity = l.Quantity, Unit = l.Unit, UnitPrice = l.UnitPrice })
                .ToList());
}
