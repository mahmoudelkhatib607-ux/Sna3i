namespace YedPro.Application.Messaging.Commands;

/// <summary>Le client ouvre (ou retrouve) sa conversation avec un artisan.</summary>
public sealed record StartConversationCommand(Guid ClientId, Guid ArtisanId) : ICommand<ConversationDto>;

internal sealed class StartConversationHandler(
    IConversationRepository conversations,
    IMessagingLookups lookups,
    IBlockingRules blocking,
    TimeProvider clock) : ICommandHandler<StartConversationCommand, ConversationDto>
{
    public async Task<Result<ConversationDto>> Handle(StartConversationCommand cmd, CancellationToken ct)
    {
        var allowed = Conversation.CanOpen(cmd.ClientId, cmd.ArtisanId);
        if (allowed.IsFailure) return allowed.Error;

        var artisan = await lookups.FindArtisanAsync(cmd.ArtisanId, ct);
        if (artisan is null) return MessagingErrors.ArtisanNotFound;
        if (await blocking.IsBlockedEitherWayAsync(cmd.ClientId, cmd.ArtisanId, ct)) return MessagingErrors.CannotContact;

        var conversation = await conversations.FindBetweenAsync(cmd.ClientId, cmd.ArtisanId, ct);
        if (conversation is null)
        {
            var opened = Conversation.Open(cmd.ClientId, cmd.ArtisanId, clock.GetUtcNow().UtcDateTime);
            if (opened.IsFailure) return opened.Error;
            conversation = opened.Value;
            conversations.Add(conversation);
        }

        return new ConversationDto(conversation.Id, cmd.ArtisanId, artisan.FullName, artisan.AvatarUrl, null,
            conversation.LastMessageAt, 0);
    }
}
