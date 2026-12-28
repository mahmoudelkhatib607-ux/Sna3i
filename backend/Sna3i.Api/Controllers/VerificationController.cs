using System.Collections.Concurrent;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>
/// Vérification renforcée : confirmation du téléphone par SMS (code à 6 chiffres) et dépôt
/// des pièces (CIN recto/verso, patente). Les pièces sont stockées dans App_Data/private-docs,
/// jamais servies en statique : seuls leur propriétaire et les administrateurs peuvent les lire.
/// </summary>
[Authorize]
[ApiController]
[Route("verification")]
public class VerificationController : ControllerBase
{
    private const long MaxDocBytes = 8 * 1024 * 1024;
    private const int MaxDocsPerUser = 8;
    private static readonly TimeSpan ResendDelay = TimeSpan.FromSeconds(60);
    private const int MaxCodeAttempts = 5;

    // Limites en mémoire (suffisant pour une instance unique).
    private static readonly ConcurrentDictionary<Guid, DateTime> LastSent = new();
    private static readonly ConcurrentDictionary<Guid, int> Attempts = new();

    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly SmsSender _sms;
    private readonly string _docsRoot;

    public VerificationController(AppDbContext db, UserManager<ApplicationUser> users, SmsSender sms, IWebHostEnvironment env)
    {
        _db = db;
        _users = users;
        _sms = sms;
        _docsRoot = DocsRoot(env);
    }

    public static string DocsRoot(IWebHostEnvironment env) => Path.Combine(env.ContentRootPath, "App_Data", "private-docs");

    /// <summary>GET /verification/me — état : téléphone, pièces déposées, badge.</summary>
    [HttpGet("me")]
    public async Task<VerificationStatusDto> Me()
    {
        var me = User.GetUserId();
        var user = await _db.Users.Include(u => u.ArtisanProfile).FirstAsync(u => u.Id == me);
        var docs = await Docs(_db.VerificationDocuments.Where(d => d.UserId == me)).ToListAsync();
        return new VerificationStatusDto(user.PhoneNumber, user.PhoneNumberConfirmed,
            user.ArtisanProfile is not null, user.ArtisanProfile?.IsVerified == true, docs);
    }

    /// <summary>POST /verification/phone/send — envoie un code à 6 chiffres (1 envoi par minute).</summary>
    [HttpPost("phone/send")]
    public async Task<IActionResult> SendCode(SendPhoneCodeDto dto)
    {
        var me = User.GetUserId();
        var phone = SmsSender.NormalizeTunisian(dto.Phone);
        if (phone is null) return BadRequest("Numéro invalide. Exemple : 22 123 456.");
        if (LastSent.TryGetValue(me, out var last) && DateTime.UtcNow - last < ResendDelay)
            return StatusCode(StatusCodes.Status429TooManyRequests,
                $"Patientez {Math.Ceiling((ResendDelay - (DateTime.UtcNow - last)).TotalSeconds)} s avant de redemander un code.");
        if (await _db.Users.AnyAsync(u => u.Id != me && u.PhoneNumber == phone && u.PhoneNumberConfirmed))
            return Conflict("Ce numéro est déjà vérifié sur un autre compte.");

        var user = await _users.FindByIdAsync(me.ToString());
        if (user is null) return NotFound();
        var code = await _users.GenerateChangePhoneNumberTokenAsync(user, phone);
        LastSent[me] = DateTime.UtcNow;
        Attempts[me] = 0;
        await _sms.SendAsync(phone, $"Sna3i : votre code de vérification est {code}. Il expire dans quelques minutes. Ne le partagez avec personne.");
        return NoContent();
    }

    /// <summary>POST /verification/phone/verify — valide le code et enregistre le numéro comme vérifié.</summary>
    [HttpPost("phone/verify")]
    public async Task<IActionResult> VerifyCode(VerifyPhoneDto dto)
    {
        var me = User.GetUserId();
        var phone = SmsSender.NormalizeTunisian(dto.Phone);
        if (phone is null) return BadRequest("Numéro invalide.");
        var tries = Attempts.AddOrUpdate(me, 1, (_, n) => n + 1);
        if (tries > MaxCodeAttempts) return BadRequest("Trop d'essais. Demandez un nouveau code.");

        var user = await _users.FindByIdAsync(me.ToString());
        if (user is null) return NotFound();
        var result = await _users.ChangePhoneNumberAsync(user, phone, dto.Code.Trim());
        if (!result.Succeeded) return BadRequest("Code incorrect ou expiré.");
        Attempts.TryRemove(me, out _);
        return NoContent();
    }

    /// <summary>
    /// POST /verification/documents — dépôt d'une pièce (champ « file », champ « type »).
    /// JPG, PNG, WEBP ou PDF, 8 Mo max. Remplace la pièce du même type encore en attente.
    /// </summary>
    [HttpPost("documents")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<ActionResult<VerificationDocumentDto>> Upload([FromForm] IFormFile file, [FromForm] DocumentType type, CancellationToken ct)
    {
        var me = User.GetUserId();
        if (file is null || file.Length == 0) return BadRequest("Fichier manquant.");
        if (file.Length > MaxDocBytes) return BadRequest("Fichier trop volumineux (8 Mo max).");
        if (!Enum.IsDefined(type)) return BadRequest("Type de pièce inconnu.");

        var (ext, contentType) = await SniffAsync(file, ct);
        if (ext is null) return BadRequest("Format non accepté : JPG, PNG, WEBP ou PDF.");

        var previous = await _db.VerificationDocuments
            .Where(d => d.UserId == me && d.Type == type && d.Status != DocumentStatus.Approved).ToListAsync(ct);
        if (await _db.VerificationDocuments.CountAsync(d => d.UserId == me, ct) - previous.Count >= MaxDocsPerUser)
            return BadRequest("Nombre maximal de pièces atteint.");

        Directory.CreateDirectory(_docsRoot);
        var stored = $"{Guid.NewGuid():N}{ext}";
        await using (var fs = System.IO.File.Create(Path.Combine(_docsRoot, stored)))
            await file.CopyToAsync(fs, ct);

        foreach (var p in previous) DeleteFile(p.StoredName);
        _db.VerificationDocuments.RemoveRange(previous);
        var doc = new VerificationDocument
        {
            UserId = me, Type = type, StoredName = stored, ContentType = contentType!, Size = file.Length,
            OriginalName = Path.GetFileName(file.FileName).Length > 200 ? Path.GetFileName(file.FileName)[..200] : Path.GetFileName(file.FileName)
        };
        _db.VerificationDocuments.Add(doc);
        await _db.SaveChangesAsync(ct);
        return ToDto(doc);
    }

    /// <summary>DELETE /verification/documents/{id} — retirer une pièce non encore validée.</summary>
    [HttpDelete("documents/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var doc = await _db.VerificationDocuments.FirstOrDefaultAsync(d => d.Id == id && d.UserId == User.GetUserId());
        if (doc is null) return NotFound();
        if (doc.Status == DocumentStatus.Approved) return BadRequest("Une pièce validée ne peut pas être retirée.");
        DeleteFile(doc.StoredName);
        _db.VerificationDocuments.Remove(doc);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>GET /verification/documents/{id}/file — lecture du fichier (propriétaire ou admin).</summary>
    [HttpGet("documents/{id:guid}/file")]
    public async Task<IActionResult> File(Guid id)
    {
        var doc = await _db.VerificationDocuments.FindAsync(id);
        if (doc is null) return NotFound();
        if (doc.UserId != User.GetUserId() && !User.IsInRole(Roles.Admin)) return NotFound();
        var path = Path.Combine(_docsRoot, doc.StoredName);
        if (!System.IO.File.Exists(path)) return NotFound();
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["Cache-Control"] = "private, no-store";
        return PhysicalFile(path, doc.ContentType);
    }

    public static IQueryable<VerificationDocumentDto> Docs(IQueryable<VerificationDocument> q) =>
        q.OrderBy(d => d.Type).ThenByDescending(d => d.UploadedAt)
            .Select(d => new VerificationDocumentDto(d.Id, d.Type, d.Status, d.OriginalName, d.ContentType, d.Size, d.UploadedAt, d.ReviewNote));

    private static VerificationDocumentDto ToDto(VerificationDocument d) =>
        new(d.Id, d.Type, d.Status, d.OriginalName, d.ContentType, d.Size, d.UploadedAt, d.ReviewNote);

    private void DeleteFile(string stored)
    {
        try { System.IO.File.Delete(Path.Combine(_docsRoot, Path.GetFileName(stored))); } catch { /* déjà absent */ }
    }

    /// <summary>Type réel d'après les premiers octets (on ne se fie pas à l'extension).</summary>
    private static async Task<(string? ext, string? contentType)> SniffAsync(IFormFile file, CancellationToken ct)
    {
        var head = new byte[12];
        await using var s = file.OpenReadStream();
        var n = await s.ReadAsync(head, ct);
        if (n >= 3 && head[0] == 0xFF && head[1] == 0xD8 && head[2] == 0xFF) return (".jpg", "image/jpeg");
        if (n >= 8 && head[0] == 0x89 && head[1] == 0x50 && head[2] == 0x4E && head[3] == 0x47) return (".png", "image/png");
        if (n >= 12 && head[0] == 0x52 && head[1] == 0x49 && head[2] == 0x46 && head[3] == 0x46
            && head[8] == 0x57 && head[9] == 0x45 && head[10] == 0x42 && head[11] == 0x50) return (".webp", "image/webp");
        if (n >= 5 && head[0] == 0x25 && head[1] == 0x50 && head[2] == 0x44 && head[3] == 0x46 && head[4] == 0x2D) return (".pdf", "application/pdf");
        return (null, null);
    }
}
