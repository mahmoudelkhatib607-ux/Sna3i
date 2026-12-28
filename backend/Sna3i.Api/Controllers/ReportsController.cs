using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>Signalements (publication, commentaire, utilisateur) — traités dans le back-office.</summary>
[Authorize]
[ApiController]
[Route("reports")]
public class ReportsController : ControllerBase
{
    private readonly AppDbContext _db;
    public ReportsController(AppDbContext db) => _db = db;

    /// <summary>POST /reports — signaler un contenu ou une personne.</summary>
    [HttpPost]
    public async Task<IActionResult> Create(CreateReportDto dto)
    {
        var me = User.GetUserId();
        if (!Enum.IsDefined(dto.TargetType)) return BadRequest("Type de signalement inconnu.");
        if (string.IsNullOrWhiteSpace(dto.Reason)) return BadRequest("Motif requis.");

        var exists = dto.TargetType switch
        {
            ReportTargetType.Post => await _db.Posts.AnyAsync(p => p.Id == dto.TargetId),
            ReportTargetType.Comment => await _db.PostComments.AnyAsync(c => c.Id == dto.TargetId),
            ReportTargetType.User => dto.TargetId != me && await _db.Users.AnyAsync(u => u.Id == dto.TargetId),
            _ => false
        };
        if (!exists) return NotFound();

        // Un seul signalement ouvert par personne et par cible.
        var already = await _db.Reports.AnyAsync(r => r.ReporterId == me && r.TargetType == dto.TargetType
                                                       && r.TargetId == dto.TargetId && r.Status == ReportStatus.Open);
        if (!already)
        {
            _db.Reports.Add(new Report
            {
                ReporterId = me,
                TargetType = dto.TargetType,
                TargetId = dto.TargetId,
                Reason = dto.Reason.Trim(),
                Details = string.IsNullOrWhiteSpace(dto.Details) ? null : dto.Details.Trim()
            });
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }
}
