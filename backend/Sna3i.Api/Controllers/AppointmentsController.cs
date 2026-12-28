using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

/// <summary>
/// Agenda : disponibilités hebdomadaires de l'artisan (heure de Tunis), créneaux libres d'une heure,
/// prise de rendez-vous par le client, confirmation / refus par l'artisan, annulation.
/// Les rappels (24 h et 1 h avant) sont envoyés par <see cref="AppointmentReminderService"/>.
/// </summary>
[ApiController]
[Route("")]
public class AppointmentsController : ControllerBase
{
    public const int SlotMinutes = 60;
    private const int MinNoticeMinutes = 120;   // pas de réservation à moins de 2 h
    private const int MaxDaysAhead = 60;

    /// <summary>Horaires par défaut tant que l'artisan n'a rien défini : lun.–sam., 8 h–12 h et 14 h–18 h.</summary>
    private static readonly AvailabilitySlotDto[] DefaultSlots =
        Enumerable.Range(1, 6).SelectMany(d => new[]
        {
            new AvailabilitySlotDto(d, 8 * 60, 12 * 60),
            new AvailabilitySlotDto(d, 14 * 60, 18 * 60)
        }).ToArray();

    private readonly AppDbContext _db;
    private readonly NotificationService _notify;

    public AppointmentsController(AppDbContext db, NotificationService notify)
    {
        _db = db;
        _notify = notify;
    }

    /// <summary>GET /artisans/{id}/availability — horaires hebdomadaires.</summary>
    [HttpGet("artisans/{id:guid}/availability")]
    public async Task<ActionResult<AvailabilityDto>> Availability(Guid id)
    {
        if (!await _db.ArtisanProfiles.AnyAsync(p => p.UserId == id)) return NotFound();
        var (slots, isDefault) = await RulesAsync(id);
        return new AvailabilityDto(slots, isDefault);
    }

    /// <summary>PUT /artisans/me/availability — l'artisan définit ses horaires (remplace tout).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPut("artisans/me/availability")]
    public async Task<IActionResult> SetAvailability(AvailabilitySlotDto[] slots)
    {
        var me = User.GetUserId();
        if (slots.Length > 7 * 4) return BadRequest("Trop de plages horaires.");
        foreach (var s in slots)
        {
            if (s.DayOfWeek is < 0 or > 6 || s.StartMinute < 0 || s.EndMinute > 1440 || s.EndMinute - s.StartMinute < SlotMinutes)
                return BadRequest("Plage horaire invalide (au moins une heure).");
        }
        foreach (var day in slots.GroupBy(s => s.DayOfWeek))
        {
            var ordered = day.OrderBy(s => s.StartMinute).ToList();
            for (var i = 1; i < ordered.Count; i++)
                if (ordered[i].StartMinute < ordered[i - 1].EndMinute)
                    return BadRequest("Deux plages se chevauchent le même jour.");
        }

        await _db.AvailabilitySlots.Where(a => a.ArtisanId == me).ExecuteDeleteAsync();
        _db.AvailabilitySlots.AddRange(slots.Select(s => new AvailabilitySlot
        {
            ArtisanId = me, DayOfWeek = s.DayOfWeek, StartMinute = s.StartMinute, EndMinute = s.EndMinute
        }));
        // Aucune plage = « pas de rendez-vous en ligne » : on garde une ligne vide pour ne pas
        // retomber sur les horaires par défaut.
        if (slots.Length == 0)
            _db.AvailabilitySlots.Add(new AvailabilitySlot { ArtisanId = me, DayOfWeek = 0, StartMinute = 0, EndMinute = 0 });
        await _db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>GET /artisans/{id}/slots?days=14 — créneaux libres jour par jour (heure de Tunis).</summary>
    [HttpGet("artisans/{id:guid}/slots")]
    public async Task<ActionResult<IEnumerable<FreeDayDto>>> Slots(Guid id, [FromQuery] int days = 14)
    {
        if (!await _db.ArtisanProfiles.AnyAsync(p => p.UserId == id)) return NotFound();
        days = Math.Clamp(days, 1, MaxDaysAhead);
        return (await FreeSlotsAsync(id, TunisTime.Today, days))
            .Select(d => new FreeDayDto(d.Key.ToString("yyyy-MM-dd"),
                d.Value.Select(t => new FreeSlotDto(t, TunisTime.ToLocal(t).ToString("HH:mm")))))
            .ToList();
    }

    /// <summary>POST /appointments — le client réserve un créneau libre (en attente de confirmation).</summary>
    [Authorize]
    [HttpPost("appointments")]
    public async Task<ActionResult<AppointmentDto>> Book(CreateAppointmentDto dto)
    {
        var me = User.GetUserId();
        if (me == dto.ArtisanId) return BadRequest("Vous ne pouvez pas prendre rendez-vous avec vous-même.");
        if (!await _db.ArtisanProfiles.AnyAsync(p => p.UserId == dto.ArtisanId)) return NotFound("Artisan introuvable.");
        if (await SocialRules.IsBlockedEitherWayAsync(_db, me, dto.ArtisanId))
            return StatusCode(StatusCodes.Status403Forbidden, "Vous ne pouvez pas prendre rendez-vous avec cette personne.");
        if (await _db.Appointments.CountAsync(a => a.ClientId == me && a.ArtisanId == dto.ArtisanId
                && a.Status == AppointmentStatus.Requested) >= 3)
            return BadRequest("Vous avez déjà 3 demandes en attente avec cet artisan.");

        var start = DateTime.SpecifyKind(dto.StartAt.ToUniversalTime(), DateTimeKind.Utc);
        var day = DateOnly.FromDateTime(TunisTime.ToLocal(start));
        var free = await FreeSlotsAsync(dto.ArtisanId, day, 1);
        if (!free.TryGetValue(day, out var list) || !list.Contains(start))
            return Conflict("Ce créneau n'est plus disponible. Choisissez-en un autre.");

        var appt = new Appointment
        {
            ArtisanId = dto.ArtisanId,
            ClientId = me,
            StartAt = start,
            EndAt = start.AddMinutes(SlotMinutes),
            Note = string.IsNullOrWhiteSpace(dto.Note) ? null : dto.Note.Trim(),
            Address = string.IsNullOrWhiteSpace(dto.Address) ? null : dto.Address.Trim()
        };
        _db.Appointments.Add(appt);
        try { await _db.SaveChangesAsync(); }
        catch (DbUpdateException) { return Conflict("Ce créneau vient d'être réservé. Choisissez-en un autre."); }

        var clientName = (await _db.Users.FindAsync(me))!.FullName;
        await _notify.PushAsync(dto.ArtisanId, NotificationType.Appointment, "Demande de rendez-vous",
            Loc.T("{0} — {1}", clientName, Loc.Date(start)), "/agenda");
        return (await ProjectAsync(_db.Appointments.Where(a => a.Id == appt.Id), me)).Single();
    }

    /// <summary>GET /appointments?scope=upcoming|past — mes rendez-vous (client et artisan).</summary>
    [Authorize]
    [HttpGet("appointments")]
    public async Task<IEnumerable<AppointmentDto>> Mine([FromQuery] string scope = "upcoming")
    {
        var me = User.GetUserId();
        var now = DateTime.UtcNow;
        var q = _db.Appointments.Where(a => a.ClientId == me || a.ArtisanId == me);
        q = scope == "past"
            ? q.Where(a => a.EndAt < now).OrderByDescending(a => a.StartAt)
            : q.Where(a => a.EndAt >= now).OrderBy(a => a.StartAt);
        return await ProjectAsync(q.Take(100), me);
    }

    [Authorize]
    [HttpPost("appointments/{id:guid}/confirm")]
    public Task<IActionResult> Confirm(Guid id) => ChangeAsync(id, AppointmentStatus.Confirmed);

    [Authorize]
    [HttpPost("appointments/{id:guid}/decline")]
    public Task<IActionResult> Decline(Guid id) => ChangeAsync(id, AppointmentStatus.Declined);

    [Authorize]
    [HttpPost("appointments/{id:guid}/cancel")]
    public Task<IActionResult> Cancel(Guid id) => ChangeAsync(id, AppointmentStatus.Cancelled);

    private async Task<IActionResult> ChangeAsync(Guid id, AppointmentStatus to)
    {
        var me = User.GetUserId();
        var a = await _db.Appointments.Include(x => x.Artisan).Include(x => x.Client).FirstOrDefaultAsync(x => x.Id == id);
        if (a is null) return NotFound();
        var isArtisan = a.ArtisanId == me;
        if (!isArtisan && a.ClientId != me) return Forbid();
        if (a.EndAt < DateTime.UtcNow) return BadRequest("Ce rendez-vous est passé.");

        var allowed = to switch
        {
            AppointmentStatus.Confirmed => isArtisan && a.Status == AppointmentStatus.Requested,
            AppointmentStatus.Declined => isArtisan && a.Status == AppointmentStatus.Requested,
            AppointmentStatus.Cancelled => a.Status is AppointmentStatus.Requested or AppointmentStatus.Confirmed,
            _ => false
        };
        if (!allowed) return BadRequest("Action impossible pour ce rendez-vous.");

        a.Status = to;
        a.RespondedAt = DateTime.UtcNow;
        if (to == AppointmentStatus.Confirmed)
        {
            // Pas de rappel « la veille » juste après une confirmation de dernière minute.
            var left = a.StartAt - DateTime.UtcNow;
            if (left <= TimeSpan.FromHours(24)) a.Reminder24hSent = true;
            if (left <= TimeSpan.FromHours(1)) a.Reminder1hSent = true;
        }
        await _db.SaveChangesAsync();

        var when = Loc.Date(a.StartAt);
        var (target, title, body) = to switch
        {
            AppointmentStatus.Confirmed => (a.ClientId, (LocText)"Rendez-vous confirmé ✅", Loc.T("{0} — {1}", a.Artisan.FullName, when)),
            AppointmentStatus.Declined => (a.ClientId, "Rendez-vous refusé", Loc.T("{0} n'est pas disponible {1}. Choisissez un autre créneau.", a.Artisan.FullName, when)),
            _ => (isArtisan ? a.ClientId : a.ArtisanId, "Rendez-vous annulé",
                Loc.T("{0} a annulé le rendez-vous du {1}.", isArtisan ? a.Artisan.FullName : a.Client.FullName, when))
        };
        await _notify.PushAsync(target, NotificationType.Appointment, title, body, "/agenda");
        return NoContent();
    }

    // ---------------- calcul des créneaux ----------------

    private async Task<(List<AvailabilitySlotDto> slots, bool isDefault)> RulesAsync(Guid artisanId)
    {
        var rules = await _db.AvailabilitySlots.Where(a => a.ArtisanId == artisanId)
            .OrderBy(a => a.DayOfWeek).ThenBy(a => a.StartMinute)
            .Select(a => new AvailabilitySlotDto(a.DayOfWeek, a.StartMinute, a.EndMinute)).ToListAsync();
        if (rules.Count == 0) return (DefaultSlots.ToList(), true);
        return (rules.Where(r => r.EndMinute > r.StartMinute).ToList(), false);
    }

    /// <summary>Créneaux libres (UTC) par jour de Tunis, à partir de <paramref name="from"/>.</summary>
    private async Task<Dictionary<DateOnly, List<DateTime>>> FreeSlotsAsync(Guid artisanId, DateOnly from, int days)
    {
        var (rules, _) = await RulesAsync(artisanId);
        var rangeStart = TunisTime.ToUtc(from, 0);
        var rangeEnd = TunisTime.ToUtc(from.AddDays(days), 0);
        var taken = (await _db.Appointments
            .Where(a => a.ArtisanId == artisanId && a.StartAt < rangeEnd && a.EndAt > rangeStart
                        && (a.Status == AppointmentStatus.Requested || a.Status == AppointmentStatus.Confirmed))
            .Select(a => new { a.StartAt, a.EndAt }).ToListAsync());
        var earliest = DateTime.UtcNow.AddMinutes(MinNoticeMinutes);
        var lastDay = TunisTime.Today.AddDays(MaxDaysAhead);

        var result = new Dictionary<DateOnly, List<DateTime>>();
        for (var i = 0; i < days; i++)
        {
            var day = from.AddDays(i);
            if (day > lastDay) break;
            var list = new List<DateTime>();
            foreach (var r in rules.Where(r => r.DayOfWeek == (int)day.DayOfWeek))
            {
                for (var m = r.StartMinute; m + SlotMinutes <= r.EndMinute; m += SlotMinutes)
                {
                    var start = TunisTime.ToUtc(day, m);
                    var end = start.AddMinutes(SlotMinutes);
                    if (start < earliest) continue;
                    if (taken.Any(t => t.StartAt < end && t.EndAt > start)) continue;
                    list.Add(start);
                }
            }
            result[day] = list;
        }
        return result;
    }

    private static Task<List<AppointmentDto>> ProjectAsync(IQueryable<Appointment> q, Guid me) =>
        q.Select(a => new AppointmentDto(a.Id, a.ArtisanId, a.Artisan.FullName, a.Artisan.AvatarUrl,
                a.ClientId, a.Client.FullName, a.Client.AvatarUrl, a.StartAt, a.EndAt, a.Status, a.Note, a.Address, a.CreatedAt)
            { AsArtisan = a.ArtisanId == me })
            .ToListAsync();
}
