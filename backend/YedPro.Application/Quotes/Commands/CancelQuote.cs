namespace YedPro.Application.Quotes.Commands;

/// <summary>L'artisan annule un devis auquel le client n'a pas encore répondu.</summary>
public sealed record CancelQuoteCommand(Guid ArtisanId, Guid QuoteId) : ICommand;

internal sealed class CancelQuoteHandler(IQuoteRepository quotes, TimeProvider clock) : ICommandHandler<CancelQuoteCommand>
{
    public async Task<Result<Unit>> Handle(CancelQuoteCommand cmd, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(cmd.QuoteId, ct);
        if (quote is null) return Error.NotFound();
        return quote.Cancel(cmd.ArtisanId, clock.GetUtcNow().UtcDateTime).ToUnit();
    }
}
