namespace YedPro.Application.Quotes.Commands;

/// <summary>Le client accepte ou refuse un devis.</summary>
public sealed record RespondToQuoteCommand(Guid ClientId, Guid QuoteId, bool Accept) : ICommand;

internal sealed class RespondToQuoteHandler(IQuoteRepository quotes, TimeProvider clock)
    : ICommandHandler<RespondToQuoteCommand>
{
    public async Task<Result<Unit>> Handle(RespondToQuoteCommand cmd, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(cmd.QuoteId, ct);
        if (quote is null) return Error.NotFound();

        var now = clock.GetUtcNow().UtcDateTime;
        return (cmd.Accept ? quote.Accept(cmd.ClientId, now) : quote.Reject(cmd.ClientId, now)).ToUnit();
    }
}
