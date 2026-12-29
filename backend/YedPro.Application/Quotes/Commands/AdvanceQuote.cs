namespace YedPro.Application.Quotes.Commands;

/// <summary>L'artisan fait avancer les travaux d'un devis accepté (en cours, terminés).</summary>
public sealed record AdvanceQuoteCommand(Guid ArtisanId, Guid QuoteId, QuoteStatus Target) : ICommand;

internal sealed class AdvanceQuoteHandler(IQuoteRepository quotes, TimeProvider clock)
    : ICommandHandler<AdvanceQuoteCommand>
{
    public async Task<Result<Unit>> Handle(AdvanceQuoteCommand cmd, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(cmd.QuoteId, ct);
        if (quote is null) return Error.NotFound();
        return quote.AdvanceTo(cmd.Target, cmd.ArtisanId, clock.GetUtcNow().UtcDateTime).ToUnit();
    }
}
