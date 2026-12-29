using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

// ---------- Demandes de travaux ----------

public record CreateJobRequestDto
{
    [Range(1, int.MaxValue)] public int TradeId { get; init; }
    public int? CityId { get; init; }
    [Required, MinLength(5), MaxLength(120)] public string Title { get; init; } = "";
    [Required, MinLength(10), MaxLength(3000)] public string Description { get; init; } = "";
    [Range(0, 10_000_000)] public decimal? Budget { get; init; }
    public bool IsUrgent { get; init; }
    public DateTime? PreferredDate { get; init; }
    [MaxLength(6)] public string[] PhotoUrls { get; init; } = Array.Empty<string>();
}

public record JobResponseDto(Guid ArtisanId, string ArtisanName, string? ArtisanAvatarUrl, bool ArtisanVerified,
    double ArtisanRating, Guid ConversationId, DateTime CreatedAt);

public record JobRequestDto(
    Guid Id,
    Guid ClientId,
    string ClientName,
    string? ClientAvatarUrl,
    int TradeId,
    string Trade,
    int? CityId,
    string? City,
    string Title,
    string Description,
    decimal? Budget,
    bool IsUrgent,
    DateTime? PreferredDate,
    JobRequestStatus Status,
    DateTime CreatedAt,
    string[] Photos,
    int ResponsesCount)
{
    public bool IsMine { get; init; }
    public bool RespondedByMe { get; init; }
    /// <summary>Conversation ouverte par ma réponse (artisan) — pour y retourner.</summary>
    public Guid? MyConversationId { get; init; }
    public Guid? AssignedArtisanId { get; init; }
    /// <summary>Visible du seul auteur de la demande.</summary>
    public IEnumerable<JobResponseDto>? Responses { get; init; }
}

public record RespondJobRequestDto([Required, MinLength(2), MaxLength(2000)] string Message);

// ---------- Agenda ----------

public record AvailabilitySlotDto([Range(0, 6)] int DayOfWeek, [Range(0, 1440)] int StartMinute, [Range(0, 1440)] int EndMinute);

public record AvailabilityDto(IEnumerable<AvailabilitySlotDto> Slots, bool IsDefault);

public record FreeSlotDto(DateTime StartAt, string Label);
public record FreeDayDto(string Date, IEnumerable<FreeSlotDto> Slots);

public record CreateAppointmentDto
{
    public Guid ArtisanId { get; init; }
    public DateTime StartAt { get; init; }
    [MaxLength(1000)] public string? Note { get; init; }
    [MaxLength(300)] public string? Address { get; init; }
}

public record AppointmentDto(
    Guid Id,
    Guid ArtisanId,
    string ArtisanName,
    string? ArtisanAvatarUrl,
    Guid ClientId,
    string ClientName,
    string? ClientAvatarUrl,
    DateTime StartAt,
    DateTime EndAt,
    AppointmentStatus Status,
    string? Note,
    string? Address,
    DateTime CreatedAt)
{
    /// <summary>L'utilisateur connecté est l'artisan de ce rendez-vous.</summary>
    public bool AsArtisan { get; init; }
}

// ---------- Tableau de bord ----------

public record DayCountDto(string Day, int Count);

public record DashboardDto(
    int Days,
    int Views, int ViewsPrev, IEnumerable<DayCountDto> ViewsByDay,
    int Contacts, int ContactsPrev,
    int ResponseRate, double? MedianResponseMinutes, string? ResponseLabel, bool FastResponder,
    int QuotesSent, int QuotesAccepted, int QuotesPending, int QuotesCompleted, decimal Revenue,
    double AverageRating, int ReviewsCount, int Followers, int NewFollowers,
    int UpcomingAppointments, int PendingAppointments, int OpenJobRequests,
    bool IsVerified, bool PhoneVerified);

// ---------- Portfolio avant / après ----------

public record PortfolioItemDto(Guid Id, string Title, string? Description, string BeforeUrl, string AfterUrl, DateTime CreatedAt,
    IReadOnlyList<string> MoreBefore, IReadOnlyList<string> MoreAfter);

public record CreatePortfolioItemDto(
    [Required, MinLength(2), MaxLength(120)] string Title,
    [MaxLength(1000)] string? Description,
    [Required] string BeforeUrl,
    [Required] string AfterUrl,
    IReadOnlyList<string>? MoreBefore = null,
    IReadOnlyList<string>? MoreAfter = null);

// ---------- Vérification ----------

public record SendPhoneCodeDto([Required] string Phone);
public record VerifyPhoneDto([Required] string Phone, [Required] string Code);

public record VerificationDocumentDto(Guid Id, DocumentType Type, DocumentStatus Status, string OriginalName,
    string ContentType, long Size, DateTime UploadedAt, string? ReviewNote);

public record VerificationStatusDto(
    string? PhoneNumber,
    bool PhoneConfirmed,
    bool IsArtisan,
    bool IsVerified,
    IEnumerable<VerificationDocumentDto> Documents);

public record VerificationQueueItemDto(
    Guid UserId,
    string FullName,
    string? AvatarUrl,
    string? CityName,
    string[] Trades,
    string? PhoneNumber,
    bool PhoneConfirmed,
    DateTime CreatedAt,
    IEnumerable<VerificationDocumentDto> Documents);

public record RejectVerificationDto([MaxLength(500)] string? Note);
