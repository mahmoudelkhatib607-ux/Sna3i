using System.ComponentModel.DataAnnotations;

namespace YedPro.Application.Contracts;

public record RegisterDto
{
    [Required, EmailAddress] public string Email { get; init; } = "";
    [Phone] public string? Phone { get; init; }
    [Required, MinLength(8), MaxLength(200)] public string Password { get; init; } = "";
    [Required, MaxLength(100)] public string FullName { get; init; } = "";
    public int? CityId { get; init; }
    // Rôles choisis à l'inscription : "Artisan", "Client" (un compte peut cumuler).
    [Required, MinLength(1)] public string[] Roles { get; init; } = Array.Empty<string>();
    // Si artisan : métiers (ids).
    public int[]? TradeIds { get; init; }
}

public record LoginDto
{
    [Required] public string Email { get; init; } = "";
    [Required] public string Password { get; init; } = "";
}

public record ForgotPasswordDto([Required, EmailAddress] string Email);

public record ResetPasswordDto
{
    [Required, EmailAddress] public string Email { get; init; } = "";
    [Required] public string Token { get; init; } = "";
    [Required, MinLength(8), MaxLength(200)] public string NewPassword { get; init; } = "";
}

public record AuthResponseDto(
    string Token,
    DateTime ExpiresAt,
    Guid UserId,
    string FullName,
    string Email,
    string[] Roles,
    string? AvatarUrl);
