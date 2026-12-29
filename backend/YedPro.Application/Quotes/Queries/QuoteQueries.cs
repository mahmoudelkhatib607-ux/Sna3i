namespace YedPro.Application.Quotes.Queries;

/// <summary>Devis d'une conversation, du plus récent au plus ancien (participants seulement).</summary>
public sealed record GetConversationQuotesQuery(Guid UserId, Guid ConversationId) : IQuery<IReadOnlyList<QuoteDto>>;

/// <summary>Devis complet (parties et coordonnées) pour le PDF (participants seulement).</summary>
public sealed record GetQuoteDocumentQuery(Guid UserId, Guid QuoteId) : IQuery<QuoteDocumentDto>;
