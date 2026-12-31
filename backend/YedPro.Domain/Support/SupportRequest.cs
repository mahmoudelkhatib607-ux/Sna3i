namespace YedPro.Domain.Support;

public enum SupportTopic
{
    Account = 0,  // connexion, mot de passe, compte suspendu
    Problem = 1,  // quelque chose ne marche pas
    Dispute = 2,  // désaccord avec un artisan ou un client
    Idea = 3,
    Other = 4
}

public enum SupportStatus
{
    Waiting = 0,  // l'équipe doit répondre
    Answered = 1, // l'équipe a répondu
    Closed = 2
}

/// <summary>
/// Demande d'aide adressée à YedPro. Une personne connectée suit l'échange dans l'application ; sans compte (ou compte
/// suspendu), elle laisse son e-mail et l'équipe lui répond par e-mail.
/// </summary>
public sealed class SupportRequest : AggregateRoot<Guid>
{
    public const int MessageMaxLength = 2000;
    public const int NameMaxLength = 200;
    public const int EmailMaxLength = 256;
    /// <summary>Demandes sans réponse qu'une même personne peut avoir en même temps.</summary>
    public const int MaxWaiting = 5;

    private readonly List<SupportMessage> _messages = [];

    private SupportRequest() { } // EF Core

    public Guid? UserId { get; private set; }
    public ApplicationUser? User { get; private set; }
    public string ContactName { get; private set; } = string.Empty;
    public string ContactEmail { get; private set; } = string.Empty;
    public SupportTopic Topic { get; private set; }
    public SupportStatus Status { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime UpdatedAt { get; private set; }
    public IReadOnlyCollection<SupportMessage> Messages => _messages;

    /// <param name="alreadyWaiting">Demandes de cette personne encore sans réponse.</param>
    public static Result<SupportRequest> Open(Guid? userId, string? name, string? email, SupportTopic topic, string? message,
        int alreadyWaiting, DateTime nowUtc)
    {
        name = name?.Trim();
        email = email?.Trim();
        if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(email)) return SupportErrors.ContactRequired;
        if (name.Length > NameMaxLength || email.Length > EmailMaxLength) return SupportErrors.TooLong;
        if (!Enum.IsDefined(topic)) return SupportErrors.UnknownTopic;
        if (alreadyWaiting >= MaxWaiting) return SupportErrors.TooManyWaiting;
        var request = new SupportRequest
        {
            Id = Guid.NewGuid(), UserId = userId, ContactName = name, ContactEmail = email, Topic = topic, CreatedAt = nowUtc
        };
        var written = request.Write(userId, fromStaff: false, message, nowUtc);
        if (written.IsFailure) return written.Error;
        request.Raise(new SupportRequested(request.Id, name, IsNew: true, nowUtc));
        return request;
    }

    /// <summary>La personne complète sa demande ; une demande fermée se rouvre.</summary>
    public Result AddByUser(Guid userId, string? message, DateTime nowUtc)
    {
        if (UserId != userId) return SupportErrors.NotFound;
        var written = Write(userId, fromStaff: false, message, nowUtc);
        if (written.IsSuccess) Raise(new SupportRequested(Id, ContactName, IsNew: false, nowUtc));
        return written;
    }

    public Result ReplyByStaff(Guid staffId, string? message, DateTime nowUtc)
    {
        if (UserId is not { } userId) return SupportErrors.AnswerByEmail;
        var written = Write(staffId, fromStaff: true, message, nowUtc);
        if (written.IsSuccess) Raise(new SupportAnswered(Id, userId, message!.Trim(), nowUtc));
        return written;
    }

    public void Close(DateTime nowUtc)
    {
        Status = SupportStatus.Closed;
        UpdatedAt = nowUtc;
    }

    private Result Write(Guid? authorId, bool fromStaff, string? text, DateTime nowUtc)
    {
        text = text?.Trim() ?? "";
        if (text.Length < 2) return SupportErrors.MessageRequired;
        if (text.Length > MessageMaxLength) return SupportErrors.TooLong;
        _messages.Add(new SupportMessage(Id, authorId, fromStaff, text, nowUtc));
        Status = fromStaff ? SupportStatus.Answered : SupportStatus.Waiting;
        UpdatedAt = nowUtc;
        return Result.Success();
    }
}

public sealed class SupportMessage
{
    private SupportMessage() { } // EF Core

    internal SupportMessage(Guid requestId, Guid? authorId, bool fromStaff, string body, DateTime createdAt)
    {
        Id = Guid.NewGuid();
        RequestId = requestId;
        AuthorId = authorId;
        FromStaff = fromStaff;
        Body = body;
        CreatedAt = createdAt;
    }

    public Guid Id { get; private set; }
    public Guid RequestId { get; private set; }
    public Guid? AuthorId { get; private set; }
    public ApplicationUser? Author { get; private set; }
    public bool FromStaff { get; private set; }
    public string Body { get; private set; } = string.Empty;
    public DateTime CreatedAt { get; private set; }
}

/// <summary>Une demande d'aide attend une réponse (nouvelle, ou complétée par la personne) : l'équipe est prévenue.</summary>
public sealed record SupportRequested(Guid RequestId, string Name, bool IsNew, DateTime OccurredAt) : IDomainEvent;

/// <summary>L'équipe a répondu : la personne est prévenue.</summary>
public sealed record SupportAnswered(Guid RequestId, Guid UserId, string Message, DateTime OccurredAt) : IDomainEvent;

public static class SupportErrors
{
    public static readonly Error NotFound = Error.NotFound();
    public static readonly Error ContactRequired = Error.Validation("Indiquez votre nom et votre e-mail.");
    public static readonly Error UnknownTopic = Error.Validation("Sujet inconnu.");
    public static readonly Error MessageRequired = Error.Validation("Écrivez votre message.");
    public static readonly Error TooLong = Error.Validation("Ce texte est trop long.");
    public static readonly Error TooManyWaiting = Error.Validation("Vous avez déjà plusieurs demandes en attente. Nous allons y répondre.");
    public static readonly Error AnswerByEmail = Error.Validation("Cette personne n'a pas de compte : répondez-lui par e-mail.");
}
