using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

public record ConversationDto(
    Guid Id,
    Guid OtherUserId,
    string OtherUserName,
    string? OtherUserAvatarUrl,
    string? LastMessage,
    DateTime LastMessageAt,
    int UnreadCount)
{
    /// <summary>Blocage dans un sens ou dans l'autre : plus de messages ni d'appels.</summary>
    public bool IsBlocked { get; init; }
    /// <summary>L'utilisateur connecté est l'artisan de cette conversation (crée les devis).</summary>
    public bool IAmArtisan { get; init; }
    /// <summary>L'interlocuteur a un profil public d'artisan.</summary>
    public bool OtherIsArtisan { get; init; }
    /// <summary>Le dernier message est de moi (« Vous : … »).</summary>
    public bool LastMessageMine { get; init; }
    /// <summary>Mon dernier message a été lu.</summary>
    public bool LastMessageRead { get; init; }
}

public record MessageDto(
    Guid Id,
    Guid ConversationId,
    Guid SenderId,
    string Body,
    DateTime SentAt,
    DateTime? ReadAt,
    string? AttachmentUrl,
    string? AttachmentType);

public record SendMessageDto(string? Body, string? AttachmentUrl, string? AttachmentType);

public record StartConversationDto(Guid ArtisanId);

/// <summary>Ligne de devis. En entrée, si UnitPrice est renseigné : Amount = Quantity × UnitPrice.</summary>
public record QuoteLineDto(string Label, decimal Amount)
{
    public decimal Quantity { get; init; } = 1;
    public string? Unit { get; init; }
    public decimal UnitPrice { get; init; }
}

public record QuoteDto(
    Guid Id,
    Guid ConversationId,
    Guid ArtisanId,
    string Title,
    QuoteStatus Status,
    decimal Total,
    DateTime CreatedAt,
    IEnumerable<QuoteLineDto> Lines)
{
    public string? Reference { get; init; }
    public decimal SubTotal { get; init; }
    public decimal VatRate { get; init; }
    public decimal VatAmount { get; init; }
    public int DepositPercent { get; init; }
    public decimal DepositAmount { get; init; }
    public DateTime? ValidUntil { get; init; }
    public bool IsExpired { get; init; }
    public string? Notes { get; init; }
    public DateTime? RespondedAt { get; init; }
    public DateTime? StartedAt { get; init; }
    public DateTime? CompletedAt { get; init; }
    public Guid? JobRequestId { get; init; }
    /// <summary>À renvoyer avec la réponse du client.</summary>
    public int Version { get; init; }
    /// <summary>Dernière modification par l'artisan (null si jamais modifié).</summary>
    public DateTime? RevisedAt { get; init; }
}

/// <summary>Ancienne version d'un devis modifié.</summary>
public record QuoteRevisionDto(
    int Version,
    DateTime IssuedAt,
    string Title,
    decimal SubTotal,
    decimal VatRate,
    decimal Total,
    int DepositPercent,
    DateTime? ValidUntil,
    string? Notes,
    IEnumerable<QuoteLineDto> Lines);

/// <summary>Devis complet pour le PDF : parties, coordonnées et lignes.</summary>
public record QuoteDocumentDto(
    QuoteDto Quote,
    string ArtisanName,
    string? ArtisanCity,
    string? ArtisanPhone,
    string? ArtisanEmail,
    string[] ArtisanTrades,
    bool ArtisanVerified,
    string ClientName,
    string? ClientCity);

public record CreateQuoteDto
{
    [Required, MaxLength(120)] public string Title { get; init; } = "";
    [Required, MinLength(1), MaxLength(40)] public QuoteLineDto[] Lines { get; init; } = Array.Empty<QuoteLineDto>();
    [Range(0, 19)] public decimal VatRate { get; init; }
    /// <summary>Durée de validité en jours (0 = sans limite).</summary>
    [Range(0, 365)] public int ValidDays { get; init; } = 30;
    [Range(0, 100)] public int DepositPercent { get; init; }
    [MaxLength(2000)] public string? Notes { get; init; }
    public Guid? JobRequestId { get; init; }
}

/// <summary>Réponse du client à la version affichée (1 si absente).</summary>
public record RespondQuoteDto(bool Accept, int Version = 1);

/// <summary>Avancement par l'artisan : 3 = travaux en cours, 4 = terminés.</summary>
public record QuoteProgressDto(QuoteStatus Status);
