using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Users.Commands;

namespace YedPro.Api.Controllers;

/// <summary>Inscription, connexion et mot de passe oublié.</summary>
[ApiController]
[Route("auth")]
public class AuthController : ApiControllerBase
{
    /// <summary>POST /auth/register — créer un compte artisan et/ou client.</summary>
    [HttpPost("register")]
    public Task<ActionResult<AuthResponseDto>> Register(RegisterDto dto) =>
        Send(new RegisterAccountCommand(dto.Email, dto.Phone, dto.Password, dto.FullName, dto.CityId, dto.Roles, dto.TradeIds));

    /// <summary>POST /auth/login — renvoie un jeton JWT.</summary>
    [HttpPost("login")]
    public Task<ActionResult<AuthResponseDto>> Login(LoginDto dto) =>
        Send(new SignInCommand(dto.Email, dto.Password));

    /// <summary>
    /// POST /auth/forgot-password — envoie un lien de réinitialisation par e-mail.
    /// Répond toujours 204 (on ne révèle pas si un compte existe).
    /// </summary>
    [HttpPost("forgot-password")]
    public Task<IActionResult> ForgotPassword(ForgotPasswordDto dto) =>
        SendNoContent(new RequestPasswordResetCommand(dto.Email));

    /// <summary>POST /auth/reset-password — définit un nouveau mot de passe avec le jeton reçu par e-mail.</summary>
    [HttpPost("reset-password")]
    public Task<IActionResult> ResetPassword(ResetPasswordDto dto) =>
        SendNoContent(new ResetPasswordCommand(dto.Email, dto.Token, dto.NewPassword));
}
