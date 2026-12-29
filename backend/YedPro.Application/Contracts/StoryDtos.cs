namespace YedPro.Application.Contracts;

public record StoryDto(
    Guid Id,
    Guid AuthorId,
    string AuthorName,
    string? AuthorAvatarUrl,
    string MediaUrl,
    string? Caption,
    DateTime CreatedAt,
    DateTime ExpiresAt);

public record CreateStoryDto(string MediaUrl, string? Caption);
