using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YedPro.Application.Verification.Commands;
using YedPro.Application.Verification.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Vérification renforcée : confirmation du téléphone par SMS (code à 6 chiffres) et dépôt
/// des pièces (CIN recto/verso, patente). Les pièces sont stockées hors du dossier public :
/// seuls leur propriétaire et les administrateurs peuvent les lire.
/// </summary>
[Authorize]
[ApiController]
[Route("verification")]
public class VerificationController : ApiControllerBase
{
    /// <summary>GET /verification/me — état : téléphone, pièces déposées, badge.</summary>
    [HttpGet("me")]
    public Task<ActionResult<VerificationStatusDto>> Me() =>
        Send(new GetMyVerificationQuery(CurrentUserId));

    /// <summary>POST /verification/phone/send — envoie un code à 6 chiffres (1 envoi par minute).</summary>
    [HttpPost("phone/send")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> SendCode(SendPhoneCodeDto dto) =>
        SendNoContent(new SendPhoneCodeCommand(CurrentUserId, dto.Phone));

    /// <summary>POST /verification/phone/verify — valide le code et enregistre le numéro comme vérifié.</summary>
    [HttpPost("phone/verify")]
    [EnableRateLimiting(RateLimits.Content)]
    public Task<IActionResult> VerifyCode(VerifyPhoneDto dto) =>
        SendNoContent(new ConfirmPhoneCommand(CurrentUserId, dto.Phone, dto.Code));

    /// <summary>
    /// POST /verification/documents — dépôt d'une pièce (champ « file », champ « type »).
    /// JPG, PNG, WEBP ou PDF, 8 Mo max. Remplace la pièce du même type encore en attente.
    /// </summary>
    [HttpPost("documents")]
    [EnableRateLimiting(RateLimits.Uploads)]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<ActionResult<VerificationDocumentDto>> Upload([FromForm] IFormFile file, [FromForm] DocumentType type)
    {
        if (file is null || file.Length == 0) return ToActionResult(VerificationErrors.MissingFile);
        await using var content = file.OpenReadStream();
        return await Send(new SubmitVerificationDocumentCommand(CurrentUserId, type, Path.GetFileName(file.FileName),
            file.Length, content));
    }

    /// <summary>DELETE /verification/documents/{id} — retirer une pièce non encore validée.</summary>
    [HttpDelete("documents/{id:guid}")]
    public Task<IActionResult> Delete(Guid id) =>
        SendNoContent(new RemoveVerificationDocumentCommand(CurrentUserId, id));

    /// <summary>GET /verification/documents/{id}/file — lecture du fichier (propriétaire ou admin).</summary>
    [HttpGet("documents/{id:guid}/file")]
    public async Task<IActionResult> File(Guid id)
    {
        var file = await Dispatcher.Send(new GetVerificationFileQuery(id, CurrentUserId, User.IsInRole(Roles.Admin)),
            HttpContext.RequestAborted);
        if (file.IsFailure) return ToActionResult(file.Error);
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["Cache-Control"] = "private, no-store";
        return PhysicalFile(file.Value.Path, file.Value.ContentType);
    }
}
