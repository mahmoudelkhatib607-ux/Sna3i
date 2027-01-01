using YedPro.Application.JobRequests.Commands;
using YedPro.Application.Marketplace.Commands;
using YedPro.Application.Messaging.Commands;
using YedPro.Application.Moderation.Commands;
using YedPro.Application.Reviews.Commands;
using YedPro.Application.Social.Commands;

namespace YedPro.Application.Moderation;

/// <summary>
/// Refuse, avant tout traitement, un texte qui contient une insulte de la liste : rien n'est enregistré et l'auteur est
/// invité à corriger. Messages privés compris, sans que l'administration en soit informée. Les expressions d'arnaque,
/// parfois écrites de bonne foi, ne bloquent pas : elles sont signalées (voir ReportBannedWords).
/// </summary>
internal sealed class RefuseInsultsBehavior<TRequest, TResponse>(IBannedWordRepository words)
    : IPipelineBehavior<TRequest, TResponse> where TRequest : IRequest<TResponse>
{
    public async Task<Result<TResponse>> Handle(TRequest request, Func<Task<Result<TResponse>>> next, CancellationToken ct)
    {
        var plain = PlainWords.Of(Mentions.ToPlainText(WrittenText.Of(request)));
        if (plain.Length > 0 && (await words.AllAsync(ct)).Any(w => w.Kind == BannedWordKind.Insult && PlainWords.Contains(plain, w.Plain)))
            return BannedWordErrors.Refused;
        return await next();
    }
}

/// <summary>Texte qu'une commande va montrer à d'autres personnes ; null si elle n'en porte pas.</summary>
internal static class WrittenText
{
    public static string? Of(object request) => request switch
    {
        PublishPostCommand c => c.Description,
        SharePostCommand c => c.Text,
        CommentOnPostCommand c => c.Body,
        PublishStoryCommand c => c.Caption,
        PublishListingCommand c => c.Content.Title + "\n" + c.Content.Description,
        EditListingCommand c => c.Content.Title + "\n" + c.Content.Description,
        PublishJobRequestCommand c => c.Title + "\n" + c.Description,
        SubmitReviewCommand c => c.Comment,
        SendMessageCommand c => c.Body,
        ContactSellerCommand c => c.Message,
        RespondToJobRequestCommand c => c.Message,
        _ => null
    };
}
