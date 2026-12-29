namespace YedPro.Domain.Quotes;

/// <summary>
/// Devis créé par l'artisan dans une conversation (CDC §4.7) : racine de l'agrégat (ses lignes en font partie).
/// Cycle : en attente → accepté / refusé → travaux en cours → terminés.
/// Montants en dinars : <see cref="Total"/> est le total TTC (= HT si TVA à 0 %).
/// Toute modification passe par les méthodes métier, qui vérifient les règles et publient un événement.
/// </summary>
public sealed class Quote : AggregateRoot<Guid>
{
    private readonly List<QuoteLine> _lines = new();

    private Quote() { } // EF Core

    public Guid ConversationId { get; private set; }
    public Conversation Conversation { get; private set; } = null!;

    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;

    /// <summary>Numéro lisible, par artisan et par année : D2026-0007 (absent sur les anciens devis).</summary>
    public string? Reference { get; private set; }
    public string Title { get; private set; } = string.Empty;        // "Portail fer forgé"
    public QuoteStatus Status { get; private set; } = QuoteStatus.Pending;
    public decimal Total { get; private set; }                        // TTC, en dinars (DT)
    public VatRate VatRate { get; private set; } = null!;
    public DateTime? ValidUntil { get; private set; }                 // fin de validité (UTC)
    public int DepositPercent { get; private set; }                   // acompte demandé à l'acceptation
    public string? Notes { get; private set; }                        // conditions, délais, garantie…

    public DateTime CreatedAt { get; private set; }
    public DateTime? RespondedAt { get; private set; }
    public DateTime? StartedAt { get; private set; }
    public DateTime? CompletedAt { get; private set; }

    /// <summary>Demande de travaux à l'origine du devis (optionnelle).</summary>
    public Guid? JobRequestId { get; private set; }

    public IReadOnlyCollection<QuoteLine> Lines => _lines.AsReadOnly();

    /// <summary>Total HT (somme des lignes).</summary>
    public decimal SubTotal => _lines.Sum(l => l.Amount);
    public decimal VatAmount => Total - SubTotal;
    public decimal DepositAmount => Math.Round(Total * DepositPercent / 100m, 2);

    /// <summary>Un devis en attente dont la date de validité est passée ne peut plus être accepté.</summary>
    public bool IsExpired(DateTime nowUtc) =>
        Status == QuoteStatus.Pending && ValidUntil is { } v && v < nowUtc;

    /// <summary>
    /// L'artisan de la conversation émet un devis. Les lignes sont validées dans l'ordre de saisie ;
    /// le total TTC doit être positif. Validité : jusqu'à la fin du jour J + <paramref name="validDays"/> (0 = sans limite).
    /// </summary>
    public static Result<Quote> Create(Conversation conversation, Guid artisanId, string title,
        IReadOnlyList<QuoteLineDraft> lines, VatRate vatRate, int validDays, int depositPercent, string? notes,
        Guid? jobRequestId, QuoteReference reference, DateTime nowUtc)
    {
        if (conversation.ArtisanId != artisanId)
            throw new DomainException("Seul l'artisan de la conversation peut émettre un devis.");

        var quote = new Quote
        {
            Id = Guid.NewGuid(),
            ConversationId = conversation.Id,
            Conversation = conversation,
            ArtisanId = artisanId,
            Reference = reference.Value,
            Title = title.Trim(),
            VatRate = vatRate,
            ValidUntil = validDays > 0 ? nowUtc.Date.AddDays(validDays + 1).AddSeconds(-1) : null,
            DepositPercent = depositPercent,
            Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
            JobRequestId = jobRequestId,
            CreatedAt = nowUtc
        };

        for (var i = 0; i < lines.Count; i++)
        {
            var line = QuoteLine.Create(lines[i], i);
            if (line.IsFailure) return line.Error;
            quote._lines.Add(line.Value);
        }

        var subTotal = quote.SubTotal;
        if (subTotal <= 0) return QuoteErrors.TotalMustBePositive;
        quote.Total = subTotal + vatRate.AmountOn(subTotal);

        quote.Raise(new QuoteCreated(quote.Id, conversation.Id, artisanId, conversation.ClientId, nowUtc));
        return quote;
    }

    /// <summary>Le client accepte : le devis doit être en attente et encore valide.</summary>
    public Result Accept(Guid clientId, DateTime nowUtc)
    {
        if (ClientId != clientId) return QuoteErrors.NotAllowed;
        if (Status != QuoteStatus.Pending) return QuoteErrors.AlreadyAnswered;
        if (IsExpired(nowUtc)) return QuoteErrors.Expired;

        Status = QuoteStatus.Accepted;
        RespondedAt = nowUtc;
        Raise(new QuoteAccepted(Id, ConversationId, ArtisanId, clientId, Title, JobRequestId, nowUtc));
        return Result.Success();
    }

    /// <summary>Le client refuse (possible même après expiration).</summary>
    public Result Reject(Guid clientId, DateTime nowUtc)
    {
        if (ClientId != clientId) return QuoteErrors.NotAllowed;
        if (Status != QuoteStatus.Pending) return QuoteErrors.AlreadyAnswered;

        Status = QuoteStatus.Rejected;
        RespondedAt = nowUtc;
        Raise(new QuoteRejected(Id, ConversationId, ArtisanId, clientId, Title, nowUtc));
        return Result.Success();
    }

    /// <summary>
    /// L'artisan fait avancer un devis accepté : travaux en cours, puis terminés
    /// (on peut aussi passer directement d'accepté à terminé).
    /// </summary>
    public Result AdvanceTo(QuoteStatus target, Guid artisanId, DateTime nowUtc)
    {
        if (ArtisanId != artisanId) return QuoteErrors.NotAllowed;

        switch (Status, target)
        {
            case (QuoteStatus.Accepted, QuoteStatus.InProgress):
                Status = QuoteStatus.InProgress;
                StartedAt = nowUtc;
                Raise(new QuoteWorkStarted(Id, ConversationId, ArtisanId, ClientId, Title, nowUtc));
                return Result.Success();

            case (QuoteStatus.Accepted or QuoteStatus.InProgress, QuoteStatus.Completed):
                Status = QuoteStatus.Completed;
                StartedAt ??= nowUtc;
                CompletedAt = nowUtc;
                Raise(new QuoteCompleted(Id, ConversationId, ArtisanId, ClientId, Title, JobRequestId, nowUtc));
                return Result.Success();

            default:
                return QuoteErrors.InvalidTransition;
        }
    }

    /// <summary>Client destinataire : celui de la conversation (chargée avec le devis).</summary>
    private Guid ClientId => (Conversation ?? throw new InvalidOperationException(
        "La conversation du devis doit être chargée pour connaître son client.")).ClientId;
}
