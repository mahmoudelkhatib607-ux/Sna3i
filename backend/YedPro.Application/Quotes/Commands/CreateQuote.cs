namespace YedPro.Application.Quotes.Commands;

/// <summary>L'artisan envoie un devis dans une conversation.</summary>
public sealed record CreateQuoteCommand(
    Guid ArtisanId,
    Guid ConversationId,
    string Title,
    IReadOnlyList<QuoteLineDto> Lines,
    decimal VatRate,
    int ValidDays,
    int DepositPercent,
    string? Notes,
    Guid? JobRequestId) : ICommand<QuoteDto>;

internal sealed class CreateQuoteHandler(
    IConversationRepository conversations,
    IQuoteRepository quotes,
    IJobRequestRepository jobRequests,
    IBlockingRules blocking,
    TimeProvider clock) : ICommandHandler<CreateQuoteCommand, QuoteDto>
{
    public async Task<Result<QuoteDto>> Handle(CreateQuoteCommand cmd, CancellationToken ct)
    {
        var conversation = await conversations.GetAsync(cmd.ConversationId, ct);
        if (conversation is null) return Error.NotFound();
        if (!conversation.IsArtisan(cmd.ArtisanId)) return Error.Forbidden(); // seul l'artisan de la conversation
        if (await blocking.IsBlockedEitherWayAsync(cmd.ArtisanId, conversation.ClientId, ct)) return MessagingErrors.Blocked;

        var vatRate = VatRate.Create(cmd.VatRate);
        if (vatRate.IsFailure) return vatRate.Error;

        var now = clock.GetUtcNow().UtcDateTime;
        var jobRequestId = await jobRequests.FindForQuoteAsync(conversation.Id, cmd.ArtisanId, cmd.JobRequestId, ct);
        var yearStart = new DateTime(now.Year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var issuedThisYear = await quotes.CountIssuedByArtisanSinceAsync(cmd.ArtisanId, yearStart, ct);

        var lines = cmd.Lines.Select(l => new QuoteLineDraft(l.Label, l.Quantity, l.Unit, l.UnitPrice, l.Amount)).ToList();
        var created = Quote.Create(conversation, cmd.ArtisanId, cmd.Title, lines, vatRate.Value,
            cmd.ValidDays, cmd.DepositPercent, cmd.Notes, jobRequestId, QuoteReference.Next(now.Year, issuedThisYear), now);
        if (created.IsFailure) return created.Error;

        quotes.Add(created.Value);
        conversation.RecordActivity(now);
        return QuoteMapper.ToDto(created.Value, now);
    }
}
