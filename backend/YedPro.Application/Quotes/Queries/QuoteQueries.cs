namespace YedPro.Application.Quotes.Queries;

/// <summary>Devis d'une conversation, du plus récent au plus ancien (participants seulement).</summary>
public sealed record GetConversationQuotesQuery(Guid UserId, Guid ConversationId) : IQuery<IReadOnlyList<QuoteDto>>;

/// <summary>Versions précédentes d'un devis, de la plus récente à la plus ancienne (participants seulement).</summary>
public sealed record GetQuoteRevisionsQuery(Guid UserId, Guid QuoteId) : IQuery<IReadOnlyList<QuoteRevisionDto>>;

/// <summary>Devis complet (parties et coordonnées) pour le PDF (participants seulement).</summary>
public sealed record GetQuoteDocumentQuery(Guid UserId, Guid QuoteId) : IQuery<QuoteDocumentDto>;
