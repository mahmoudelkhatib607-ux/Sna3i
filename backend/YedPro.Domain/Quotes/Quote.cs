namespace YedPro.Domain.Quotes;

/// <summary>
/// Devis créé par l'artisan dans une conversation (CDC §4.7) : racine de l'agrégat (ses lignes en font partie).
/// Cycle : en attente → accepté / refusé / annulé → travaux en cours → terminés.
/// Tant que le client n'a pas répondu, l'artisan peut le modifier : chaque modification crée une nouvelle version.
/// Montants en dinars : <see cref="Total"/> est le total TTC (= HT si TVA à 0 %).
/// Toute modification passe par les méthodes métier, qui vérifient les règles et publient un événement.
/// </summary>
public sealed class Quote : AggregateRoot<Guid>
{
    private readonly List<QuoteLine> _lines = new();
    private readonly List<QuoteRevision> _revisions = new();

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

    /// <summary>1 à l'envoi, puis +1 à chaque modification : le client répond à une version précise.</summary>
    public int Version { get; private set; } = 1;

    public DateTime CreatedAt { get; private set; }
    /// <summary>Dernière modification par l'artisan (null si jamais modifié).</summary>
    public DateTime? RevisedAt { get; private set; }
    public DateTime? RespondedAt { get; private set; }
    public DateTime? StartedAt { get; private set; }
    public DateTime? CompletedAt { get; private set; }

    /// <summary>Demande de travaux à l'origine du devis (optionnelle).</summary>
    public Guid? JobRequestId { get; private set; }

    public IReadOnlyCollection<QuoteLine> Lines => _lines.AsReadOnly();
    /// <summary>Versions précédentes (chargées seulement pour les consulter).</summary>
    public IReadOnlyCollection<QuoteRevision> Revisions => _revisions.AsReadOnly();
    /// <summary>Envoi de la version actuelle au client.</summary>
    public DateTime IssuedAt => RevisedAt ?? CreatedAt;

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
            JobRequestId = jobRequestId,
            CreatedAt = nowUtc
        };
        var written = quote.Write(title, lines, vatRate, validDays, depositPercent, notes, nowUtc);
        if (written.IsFailure) return written.Error;

        quote.Raise(new QuoteCreated(quote.Id, conversation.Id, artisanId, conversation.ClientId, nowUtc));
        return quote;
    }

    /// <summary>
    /// L'artisan modifie un devis sans réponse (même expiré : la validité repart d'aujourd'hui).
    /// L'ancienne version est gardée ; le numéro du devis et la demande de travaux ne changent pas.
    /// </summary>
    public Result Revise(Guid artisanId, string title, IReadOnlyList<QuoteLineDraft> lines, VatRate vatRate,
        int validDays, int depositPercent, string? notes, DateTime nowUtc)
    {
        if (ArtisanId != artisanId) return QuoteErrors.NotAllowed;
        if (Status != QuoteStatus.Pending) return QuoteErrors.NoLongerEditable;

        var previous = QuoteRevision.Of(this);
        var written = Write(title, lines, vatRate, validDays, depositPercent, notes, nowUtc);
        if (written.IsFailure) return written;

        _revisions.Add(previous);
        Version++;
        RevisedAt = nowUtc;
        Raise(new QuoteRevised(Id, ConversationId, ArtisanId, ClientId, nowUtc));
        return Result.Success();
    }

    /// <summary>L'artisan retire un devis sans réponse : le client ne peut plus l'accepter.</summary>
    public Result Cancel(Guid artisanId, DateTime nowUtc)
    {
        if (ArtisanId != artisanId) return QuoteErrors.NotAllowed;
        if (Status != QuoteStatus.Pending) return QuoteErrors.NoLongerEditable;

        Status = QuoteStatus.Cancelled;
        Raise(new QuoteCancelled(Id, ConversationId, ArtisanId, ClientId, Title, nowUtc));
        return Result.Success();
    }

    /// <summary>
    /// Le client accepte : le devis doit être en attente et encore valide, et <paramref name="seenVersion"/>
    /// (la version qu'il a sous les yeux) doit être l'actuelle.
    /// </summary>
    public Result Accept(Guid clientId, DateTime nowUtc, int seenVersion = 1)
    {
        var answerable = CheckAnswer(clientId, seenVersion);
        if (answerable.IsFailure) return answerable;
        if (IsExpired(nowUtc)) return QuoteErrors.Expired;

        Status = QuoteStatus.Accepted;
        RespondedAt = nowUtc;
        Raise(new QuoteAccepted(Id, ConversationId, ArtisanId, clientId, Title, JobRequestId, nowUtc));
        return Result.Success();
    }

    /// <summary>Le client refuse (possible même après expiration).</summary>
    public Result Reject(Guid clientId, DateTime nowUtc, int seenVersion = 1)
    {
        var answerable = CheckAnswer(clientId, seenVersion);
        if (answerable.IsFailure) return answerable;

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

    private Result CheckAnswer(Guid clientId, int seenVersion)
    {
        if (ClientId != clientId) return QuoteErrors.NotAllowed;
        if (Status == QuoteStatus.Cancelled) return QuoteErrors.Cancelled;
        if (Status != QuoteStatus.Pending) return QuoteErrors.AlreadyAnswered;
        return seenVersion == Version ? Result.Success() : QuoteErrors.Changed;
    }

    /// <summary>Écrit le contenu du devis ; en cas d'erreur, rien n'est modifié.</summary>
    private Result Write(string title, IReadOnlyList<QuoteLineDraft> drafts, VatRate vatRate, int validDays,
        int depositPercent, string? notes, DateTime nowUtc)
    {
        var lines = new List<QuoteLine>(drafts.Count);
        foreach (var draft in drafts)
        {
            var line = QuoteLine.Create(draft, lines.Count);
            if (line.IsFailure) return line.Error;
            lines.Add(line.Value);
        }
        var subTotal = lines.Sum(l => l.Amount);
        if (subTotal <= 0) return QuoteErrors.TotalMustBePositive;

        _lines.Clear();
        _lines.AddRange(lines);
        Title = title.Trim();
        VatRate = vatRate;
        Total = subTotal + vatRate.AmountOn(subTotal);
        ValidUntil = validDays > 0 ? nowUtc.Date.AddDays(validDays + 1).AddSeconds(-1) : null;
        DepositPercent = depositPercent;
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        return Result.Success();
    }

    /// <summary>Client destinataire : celui de la conversation (chargée avec le devis).</summary>
    private Guid ClientId => (Conversation ?? throw new InvalidOperationException(
        "La conversation du devis doit être chargée pour connaître son client.")).ClientId;
}
