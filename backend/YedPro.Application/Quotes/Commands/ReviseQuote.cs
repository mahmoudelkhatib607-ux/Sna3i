namespace YedPro.Application.Quotes.Commands;

/// <summary>L'artisan modifie un devis auquel le client n'a pas encore répondu.</summary>
public sealed record ReviseQuoteCommand(
    Guid ArtisanId,
    Guid QuoteId,
    string Title,
    IReadOnlyList<QuoteLineDto> Lines,
    decimal VatRate,
    int ValidDays,
    int DepositPercent,
    string? Notes) : ICommand<QuoteDto>;

internal sealed class ReviseQuoteHandler(IQuoteRepository quotes, IBlockingRules blocking, TimeProvider clock)
    : ICommandHandler<ReviseQuoteCommand, QuoteDto>
{
    public async Task<Result<QuoteDto>> Handle(ReviseQuoteCommand cmd, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(cmd.QuoteId, ct);
        if (quote is null) return Error.NotFound();
        if (quote.ArtisanId != cmd.ArtisanId) return QuoteErrors.NotAllowed;
        if (await blocking.IsBlockedEitherWayAsync(cmd.ArtisanId, quote.Conversation.ClientId, ct)) return MessagingErrors.Blocked;

        var vatRate = VatRate.Create(cmd.VatRate);
        if (vatRate.IsFailure) return vatRate.Error;

        var now = clock.GetUtcNow().UtcDateTime;
        var lines = cmd.Lines.Select(l => new QuoteLineDraft(l.Label, l.Quantity, l.Unit, l.UnitPrice, l.Amount)).ToList();
        var revised = quote.Revise(cmd.ArtisanId, cmd.Title, lines, vatRate.Value, cmd.ValidDays, cmd.DepositPercent, cmd.Notes, now);
        if (revised.IsFailure) return revised.Error;

        quote.Conversation.RecordActivity(now);
        return QuoteMapper.ToDto(quote, now);
    }
}
