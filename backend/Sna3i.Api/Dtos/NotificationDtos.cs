using System.ComponentModel.DataAnnotations;
using Sna3i.Api.Enums;

namespace Sna3i.Api.Dtos;

public record NotificationDto(
    Guid Id,
    NotificationType Type,
    string Title,
    string? Body,
    string? LinkUrl,
    bool IsRead,
    DateTime CreatedAt);

public record ReviewDto(
    Guid Id,
    Guid ClientId,
    string ClientName,
    int Rating,
    string? Comment,
    DateTime CreatedAt)
{
    /// <summary>Avis laissé après un devis accepté (badge « Avis vérifié »).</summary>
    public bool IsVerified { get; init; }
}

public record CreateReviewDto
{
    [Range(1, 5)] public int Rating { get; init; }
    public string? Comment { get; init; }
}
