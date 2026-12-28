using System.Net;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

[ApiController]
[Route("auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly AppDbContext _db;
    private readonly JwtTokenService _jwt;
    private readonly EmailSender _mail;
    private readonly IConfiguration _config;

    public AuthController(UserManager<ApplicationUser> users, AppDbContext db, JwtTokenService jwt,
        EmailSender mail, IConfiguration config)
    {
        _users = users;
        _db = db;
        _jwt = jwt;
        _mail = mail;
        _config = config;
    }

    /// <summary>POST /auth/register — créer un compte artisan et/ou client.</summary>
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponseDto>> Register(RegisterDto dto)
    {
        // Validation des rôles demandés (un client ne peut pas se créer "Admin").
        var requested = dto.Roles.Where(r => r is Roles.Artisan or Roles.Client).Distinct().ToArray();
        if (requested.Length == 0)
            return BadRequest("Au moins un rôle valide (Artisan ou Client) est requis.");

        if (await _users.FindByEmailAsync(dto.Email) is not null)
            return Conflict("Un compte existe déjà avec cet email.");

        var user = new ApplicationUser
        {
            UserName = dto.Email,
            Email = dto.Email,
            PhoneNumber = dto.Phone,
            FullName = dto.FullName,
            CityId = dto.CityId
        };

        var result = await _users.CreateAsync(user, dto.Password);
        if (!result.Succeeded)
            return BadRequest(result.Errors.Select(Fr));

        await _users.AddToRolesAsync(user, requested);

        // Si artisan : créer le profil pro + métiers.
        if (requested.Contains(Roles.Artisan))
        {
            var profile = new ArtisanProfile { UserId = user.Id };
            if (dto.TradeIds is { Length: > 0 })
                foreach (var tid in dto.TradeIds.Distinct())
                    profile.ArtisanTrades.Add(new ArtisanTrade { ArtisanProfileUserId = user.Id, TradeId = tid });
            _db.ArtisanProfiles.Add(profile);
            await _db.SaveChangesAsync();
        }

        return await BuildAuthResponse(user);
    }

    /// <summary>POST /auth/login — renvoie un jeton JWT.</summary>
    [HttpPost("login")]
    public async Task<ActionResult<AuthResponseDto>> Login(LoginDto dto)
    {
        var user = await _users.FindByEmailAsync(dto.Email);
        if (user is null)
            return Unauthorized("Email ou mot de passe incorrect.");

        if (await _users.IsLockedOutAsync(user))
            return LockedOut(user);

        if (!await _users.CheckPasswordAsync(user, dto.Password))
        {
            // Compteur d'échecs : verrouillage temporaire après plusieurs essais.
            if (await _users.GetLockoutEnabledAsync(user))
            {
                await _users.AccessFailedAsync(user);
                if (await _users.IsLockedOutAsync(user)) return LockedOut(user);
            }
            return Unauthorized("Email ou mot de passe incorrect.");
        }

        if (await _users.GetAccessFailedCountAsync(user) > 0)
            await _users.ResetAccessFailedCountAsync(user);

        return await BuildAuthResponse(user);
    }

    private ObjectResult LockedOut(ApplicationUser user)
    {
        var end = user.LockoutEnd ?? DateTimeOffset.MaxValue;
        if (end > DateTimeOffset.UtcNow.AddYears(1))
            return StatusCode(StatusCodes.Status403Forbidden, "Ce compte a été suspendu. Contactez le support Sna3i.");
        var minutes = Math.Max(1, (int)Math.Ceiling((end - DateTimeOffset.UtcNow).TotalMinutes));
        return StatusCode(StatusCodes.Status429TooManyRequests,
            $"Trop de tentatives. Réessayez dans {minutes} min ou réinitialisez votre mot de passe.");
    }

    /// <summary>
    /// POST /auth/forgot-password — envoie un lien de réinitialisation par e-mail.
    /// Répond toujours 204 (on ne révèle pas si un compte existe).
    /// </summary>
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordDto dto)
    {
        var user = await _users.FindByEmailAsync(dto.Email);
        if (user is null || string.IsNullOrEmpty(user.Email)) return NoContent();

        var token = await _users.GeneratePasswordResetTokenAsync(user);
        var encoded = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
        var front = (_config["App:FrontendUrl"] ?? "http://localhost:4200").TrimEnd('/');
        var link = $"{front}/reinitialiser-mot-de-passe?email={Uri.EscapeDataString(user.Email)}&token={encoded}";
        var name = WebUtility.HtmlEncode(user.FullName);

        var html = $@"<div style=""font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#1c1e21"">
<p>Bonjour {name},</p>
<p>Vous avez demandé à réinitialiser votre mot de passe Sna3i. Cliquez sur le bouton ci-dessous (lien valable 2 heures) :</p>
<p><a href=""{WebUtility.HtmlEncode(link)}"" style=""display:inline-block;background:#1877f2;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600"">Choisir un nouveau mot de passe</a></p>
<p style=""color:#65676b;font-size:13px"">Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</p>
</div>";
        await _mail.SendAsync(user.Email, "Réinitialisation de votre mot de passe Sna3i", html, "Lien : " + link);
        return NoContent();
    }

    /// <summary>POST /auth/reset-password — définit un nouveau mot de passe avec le jeton reçu par e-mail.</summary>
    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordDto dto)
    {
        const string invalid = "Lien invalide ou expiré. Refaites une demande de réinitialisation.";
        var user = await _users.FindByEmailAsync(dto.Email);
        if (user is null) return BadRequest(new[] { invalid });

        string token;
        try { token = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(dto.Token)); }
        catch (FormatException) { return BadRequest(new[] { invalid }); }

        var result = await _users.ResetPasswordAsync(user, token, dto.NewPassword);
        if (!result.Succeeded)
            return BadRequest(result.Errors.Select(e => e.Code == "InvalidToken" ? invalid : Fr(e)));

        // Débloque un verrouillage dû aux échecs de connexion (pas une suspension par l'admin).
        await _users.ResetAccessFailedCountAsync(user);
        if (user.LockoutEnd is { } end && end < DateTimeOffset.UtcNow.AddYears(1))
            await _users.SetLockoutEndDateAsync(user, null);
        return NoContent();
    }

    /// <summary>Messages Identity en français (les plus courants).</summary>
    private static string Fr(IdentityError e) => e.Code switch
    {
        "PasswordTooShort" => "Le mot de passe doit contenir au moins 6 caractères.",
        "PasswordRequiresDigit" => "Le mot de passe doit contenir au moins un chiffre.",
        "PasswordRequiresLower" => "Le mot de passe doit contenir au moins une minuscule.",
        "PasswordRequiresUpper" => "Le mot de passe doit contenir au moins une majuscule.",
        "PasswordRequiresNonAlphanumeric" => "Le mot de passe doit contenir au moins un caractère spécial.",
        "DuplicateEmail" or "DuplicateUserName" => "Un compte existe déjà avec cet e-mail.",
        "InvalidEmail" => "Adresse e-mail invalide.",
        _ => e.Description
    };

    private async Task<ActionResult<AuthResponseDto>> BuildAuthResponse(ApplicationUser user)
    {
        var roles = await _users.GetRolesAsync(user);
        var (token, expires) = _jwt.Create(user, roles);
        return Ok(new AuthResponseDto(token, expires, user.Id, user.FullName, user.Email ?? "", roles.ToArray(), user.AvatarUrl));
    }
}
