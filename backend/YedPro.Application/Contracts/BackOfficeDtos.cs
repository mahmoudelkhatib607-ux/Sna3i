using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

// ---------- Métiers et catégories ----------

/// <summary>Noms donnés par l'administrateur, pour tout le site : lus au démarrage du front.</summary>
public record CatalogDto(IReadOnlyList<CatalogTradeDto> Trades, IReadOnlyList<CatalogCategoryDto> Categories);

public record CatalogTradeDto(string Name, string? NameAr);

public record CatalogCategoryDto(int Id, string Name, string? NameAr, string Icon, bool IsArchived);

/// <summary><paramref name="Uses"/> : artisans, publications et demandes pour un métier ; annonces pour une catégorie.</summary>
public record AdminCatalogItemDto(int Id, string Name, string? NameAr, string? Icon, bool IsArchived, int Uses);

public record SaveCatalogItemDto(string? Name, string? NameAr, string? Icon, bool IsArchived);

// ---------- Message à tous ----------

public record SendBroadcastDto(string? Title, string? Body, string? TitleAr, string? BodyAr, string? Role, int? TradeId, string? Governorate);

public record BroadcastDto(Guid Id, string Title, string Body, string? TitleAr, string? BodyAr, string? Role, string? Trade,
    string? Governorate, int Recipients, string AdminName, DateTime CreatedAt);

public record AudienceDto(int Count);

// ---------- Équipe ----------

public record StaffMemberDto(Guid Id, string FullName, string? Email, string? AvatarUrl, string Role, DateTime? LastSeenAt);

public record AddStaffDto([Required] string Email, [Required] string Role);

// ---------- Mots interdits ----------

public record BannedWordDto(int Id, string Text, BannedWordKind Kind, DateTime CreatedAt);

public record AddBannedWordDto(string? Text, BannedWordKind Kind);

// ---------- Mise en avant ----------

public record FeatureArtisanDto(int Days);

// ---------- Aide ----------

public record OpenSupportRequestDto(SupportTopic Topic, string? Message, string? Name, [EmailAddress] string? Email);

public record SupportReplyDto(string? Message);

public record SupportMessageDto(Guid Id, bool FromStaff, string Body, DateTime CreatedAt)
{
    /// <summary>Membre de l'équipe qui a répondu (visible par l'équipe seulement).</summary>
    public string? Author { get; init; }
}

public record SupportRequestDto(Guid Id, SupportTopic Topic, SupportStatus Status, DateTime CreatedAt, DateTime UpdatedAt,
    IReadOnlyList<SupportMessageDto> Messages);

/// <summary>Demande vue par l'équipe. <paramref name="UserId"/> null : personne sans compte, à qui répondre par e-mail.</summary>
public record AdminSupportRequestDto(Guid Id, Guid? UserId, string Name, string Email, string? AvatarUrl, SupportTopic Topic,
    SupportStatus Status, DateTime CreatedAt, DateTime UpdatedAt, IReadOnlyList<SupportMessageDto> Messages);

public record AdminSupportPageDto(int Total, IReadOnlyList<AdminSupportRequestDto> Items);
