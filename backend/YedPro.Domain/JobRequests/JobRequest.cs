namespace YedPro.Domain.JobRequests;

/// <summary>
/// Demande de travaux : le client décrit son besoin, les artisans du métier répondent. Racine de l'agrégat
/// (ses photos et les réponses des artisans en font partie).
/// Cycle : ouverte → attribuée (devis accepté) → clôturée ; une demande clôturée sans artisan retenu peut être rouverte.
/// </summary>
public sealed class JobRequest : AggregateRoot<Guid>
{
    /// <summary>Demandes qu'un client peut publier en 24 h.</summary>
    public const int MaxPublishedPerDay = 10;

    private readonly List<JobRequestPhoto> _photos = new();
    private readonly List<JobRequestResponse> _responses = new();

    private JobRequest() { } // EF Core

    public Guid ClientId { get; private set; }
    public ApplicationUser Client { get; private set; } = null!;
    public int TradeId { get; private set; }
    public Trade Trade { get; private set; } = null!;
    public int? CityId { get; private set; }
    public City? City { get; private set; }

    public string Title { get; private set; } = string.Empty;
    public string Description { get; private set; } = string.Empty;
    public decimal? Budget { get; private set; }                 // budget indicatif (DT)
    public bool IsUrgent { get; private set; }
    public DateTime? PreferredDate { get; private set; }         // date souhaitée (jour, UTC minuit)

    public JobRequestStatus Status { get; private set; } = JobRequestStatus.Open;
    public Guid? AssignedArtisanId { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime? ClosedAt { get; private set; }

    public IReadOnlyCollection<JobRequestPhoto> Photos => _photos.AsReadOnly();
    public IReadOnlyCollection<JobRequestResponse> Responses => _responses.AsReadOnly();

    /// <summary>
    /// Le client publie une demande (métier et ville déjà vérifiés) : photos téléversées sur YedPro uniquement,
    /// au plus <see cref="MaxPublishedPerDay"/> demandes en 24 h (<paramref name="publishedLast24h"/> : déjà publiées).
    /// </summary>
    public static Result<JobRequest> Publish(Guid clientId, int tradeId, int? cityId, string title, string description,
        decimal? budget, bool isUrgent, DateTime? preferredDate, IReadOnlyList<string> photoUrls, int publishedLast24h,
        DateTime nowUtc)
    {
        if (photoUrls.Any(u => !JobRequestPhoto.IsUploadUrl(u))) return JobRequestErrors.InvalidPhoto;
        if (publishedLast24h >= MaxPublishedPerDay) return JobRequestErrors.DailyLimitReached;

        var job = new JobRequest
        {
            Id = Guid.NewGuid(),
            ClientId = clientId,
            TradeId = tradeId,
            CityId = cityId,
            Title = title.Trim(),
            Description = description.Trim(),
            Budget = budget,
            IsUrgent = isUrgent,
            PreferredDate = preferredDate?.Date,
            Status = JobRequestStatus.Open,
            CreatedAt = nowUtc
        };
        for (var i = 0; i < photoUrls.Count; i++)
            job._photos.Add(JobRequestPhoto.Create(job.Id, photoUrls[i], i));

        job.Raise(new JobRequestPublished(job.Id, clientId, tradeId, cityId, job.Title, job.Description, isUrgent, nowUtc));
        return job;
    }

    public bool IsAuthor(Guid userId) => ClientId == userId;

    /// <summary>Un artisan peut répondre à une demande ouverte, sauf à la sienne.</summary>
    public Result CanBeAnsweredBy(Guid artisanId)
    {
        if (ClientId == artisanId) return JobRequestErrors.CannotAnswerOwnRequest;
        if (Status != JobRequestStatus.Open) return JobRequestErrors.NotOpen;
        return Result.Success();
    }

    /// <summary>Réponse déjà envoyée par cet artisan (réponses chargées avec la demande).</summary>
    public JobRequestResponse? ResponseOf(Guid artisanId) => _responses.FirstOrDefault(r => r.ArtisanId == artisanId);

    /// <summary>
    /// L'artisan répond : sa réponse est rattachée à la conversation ouverte avec le client
    /// (une seule réponse par artisan : vérifier <see cref="ResponseOf"/> avant).
    /// </summary>
    public Result<JobRequestResponse> RecordResponse(Guid artisanId, Guid conversationId, DateTime nowUtc)
    {
        var allowed = CanBeAnsweredBy(artisanId);
        if (allowed.IsFailure) return allowed.Error;
        if (ResponseOf(artisanId) is not null)
            throw new DomainException("Cet artisan a déjà répondu à cette demande.");

        var response = JobRequestResponse.Create(Id, artisanId, conversationId, nowUtc);
        _responses.Add(response);
        Raise(new JobRequestAnswered(Id, ClientId, artisanId, conversationId, TradeId, Title, nowUtc));
        return response;
    }

    /// <summary>L'auteur clôture sa demande (sans effet si elle l'est déjà).</summary>
    public Result CloseBy(Guid clientId, DateTime nowUtc)
    {
        if (!IsAuthor(clientId)) return JobRequestErrors.NotAuthor;
        Close(nowUtc);
        return Result.Success();
    }

    /// <summary>L'auteur rouvre sa demande si elle est clôturée sans artisan retenu (sinon, sans effet).</summary>
    public Result ReopenBy(Guid clientId)
    {
        if (!IsAuthor(clientId)) return JobRequestErrors.NotAuthor;
        if (Status == JobRequestStatus.Closed && AssignedArtisanId is null)
        {
            Status = JobRequestStatus.Open;
            ClosedAt = null;
        }
        return Result.Success();
    }

    /// <summary>Un devis de cet artisan a été accepté : la demande encore ouverte lui est attribuée.</summary>
    public void AssignTo(Guid artisanId)
    {
        if (Status != JobRequestStatus.Open) return;
        Status = JobRequestStatus.Assigned;
        AssignedArtisanId = artisanId;
    }

    /// <summary>Clôture la demande (travaux terminés) si elle ne l’est pas déjà.</summary>
    public void Close(DateTime nowUtc)
    {
        if (Status == JobRequestStatus.Closed) return;
        Status = JobRequestStatus.Closed;
        ClosedAt = nowUtc;
    }
}
