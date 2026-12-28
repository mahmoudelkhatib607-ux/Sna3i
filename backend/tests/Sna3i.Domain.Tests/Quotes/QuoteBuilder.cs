namespace Sna3i.Domain.Tests.Quotes;

/// <summary>Fabrique de devis valides pour les tests (on ne change que ce qui compte pour le cas testé).</summary>
internal static class QuoteBuilder
{
    public static readonly DateTime Now = new(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);

    public static Conversation Conversation(Guid? clientId = null, Guid? artisanId = null) => new()
    {
        Id = Guid.NewGuid(),
        ClientId = clientId ?? Guid.NewGuid(),
        ArtisanId = artisanId ?? Guid.NewGuid()
    };

    public static QuoteLineDraft Line(string? label = "Fabrication", decimal quantity = 1, decimal unitPrice = 100m,
        decimal amount = 0m, string? unit = null) => new(label, quantity, unit, unitPrice, amount);

    public static Result<Quote> Create(Conversation? conversation = null, IReadOnlyList<QuoteLineDraft>? lines = null,
        decimal vat = 19m, int validDays = 30, int depositPercent = 0, string? notes = null, Guid? jobRequestId = null,
        string title = "Portail fer forgé", DateTime? now = null)
    {
        conversation ??= Conversation();
        return Quote.Create(conversation, conversation.ArtisanId, title, lines ?? [Line()], VatRate.Create(vat).Value,
            validDays, depositPercent, notes, jobRequestId, QuoteReference.Next(2026, 6), now ?? Now);
    }

    /// <summary>Devis valide, événement de création déjà consommé.</summary>
    public static Quote Pending(Conversation? conversation = null, int validDays = 30)
    {
        var quote = Create(conversation, validDays: validDays).Value;
        quote.ClearDomainEvents();
        return quote;
    }

    public static Quote Accepted(Conversation conversation)
    {
        var quote = Pending(conversation);
        Assert.True(quote.Accept(conversation.ClientId, Now).IsSuccess);
        quote.ClearDomainEvents();
        return quote;
    }
}
