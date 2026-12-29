namespace YedPro.Application.Quotes.Commands;

/// <summary>Le client accepte ou refuse la version du devis qu'il a lue.</summary>
public sealed record RespondToQuoteCommand(Guid ClientId, Guid QuoteId, bool Accept, int Version) : ICommand;

internal sealed class RespondToQuoteHandler(IQuoteRepository quotes, TimeProvider clock)
    : ICommandHandler<RespondToQuoteCommand>
{
    public async Task<Result<Unit>> Handle(RespondToQuoteCommand cmd, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(cmd.QuoteId, ct);
        if (quote is null) return Error.NotFound();

        var now = clock.GetUtcNow().UtcDateTime;
        return (cmd.Accept
            ? quote.Accept(cmd.ClientId, now, cmd.Version)
            : quote.Reject(cmd.ClientId, now, cmd.Version)).ToUnit();
    }
}
