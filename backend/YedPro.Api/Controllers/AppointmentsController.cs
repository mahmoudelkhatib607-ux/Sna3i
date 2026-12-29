using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Appointments.Commands;
using YedPro.Application.Appointments.Queries;

namespace YedPro.Api.Controllers;

/// <summary>
/// Agenda : disponibilités hebdomadaires de l'artisan (heure de Tunis), créneaux libres d'une heure,
/// prise de rendez-vous par le client, confirmation / refus par l'artisan, annulation.
/// Les rappels (24 h et 1 h avant) sont envoyés par <see cref="AppointmentReminderService"/>.
/// </summary>
[ApiController]
[Route("")]
public class AppointmentsController : ApiControllerBase
{
    /// <summary>GET /artisans/{id}/availability — horaires hebdomadaires.</summary>
    [HttpGet("artisans/{id:guid}/availability")]
    public Task<ActionResult<AvailabilityDto>> Availability(Guid id) =>
        Send(new GetAvailabilityQuery(id));

    /// <summary>PUT /artisans/me/availability — l'artisan définit ses horaires (remplace tout).</summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPut("artisans/me/availability")]
    public Task<IActionResult> SetAvailability(AvailabilitySlotDto[] slots) =>
        SendNoContent(new SetAvailabilityCommand(CurrentUserId, slots));

    /// <summary>GET /artisans/{id}/slots?days=14 — créneaux libres jour par jour (heure de Tunis).</summary>
    [HttpGet("artisans/{id:guid}/slots")]
    public Task<ActionResult<IReadOnlyList<FreeDayDto>>> Slots(Guid id, [FromQuery] int days = 14) =>
        Send(new GetFreeSlotsQuery(id, days));

    /// <summary>POST /appointments — le client réserve un créneau libre (en attente de confirmation).</summary>
    [Authorize]
    [HttpPost("appointments")]
    [EnableRateLimiting(RateLimits.Content)]
    public async Task<ActionResult<AppointmentDto>> Book(CreateAppointmentDto dto)
    {
        Result<Guid> booked;
        try
        {
            booked = await Dispatcher.Send(new BookAppointmentCommand(CurrentUserId, dto.ArtisanId, dto.StartAt, dto.Note, dto.Address));
        }
        catch (DbUpdateException)
        {
            // Index unique des créneaux : le créneau a été pris entre la vérification et l'enregistrement.
            return ToActionResult(AppointmentErrors.SlotJustTaken);
        }
        if (booked.IsFailure) return ToActionResult(booked.Error);
        return await Send(new GetAppointmentQuery(CurrentUserId, booked.Value));
    }

    /// <summary>GET /appointments?scope=upcoming|past — mes rendez-vous (client et artisan).</summary>
    [Authorize]
    [HttpGet("appointments")]
    public Task<ActionResult<IReadOnlyList<AppointmentDto>>> Mine([FromQuery] string scope = "upcoming") =>
        Send(new GetMyAppointmentsQuery(CurrentUserId, scope));

    [Authorize]
    [HttpPost("appointments/{id:guid}/confirm")]
    public Task<IActionResult> Confirm(Guid id) =>
        SendNoContent(new ChangeAppointmentStatusCommand(CurrentUserId, id, AppointmentStatus.Confirmed));

    [Authorize]
    [HttpPost("appointments/{id:guid}/decline")]
    public Task<IActionResult> Decline(Guid id) =>
        SendNoContent(new ChangeAppointmentStatusCommand(CurrentUserId, id, AppointmentStatus.Declined));

    [Authorize]
    [HttpPost("appointments/{id:guid}/cancel")]
    public Task<IActionResult> Cancel(Guid id) =>
        SendNoContent(new ChangeAppointmentStatusCommand(CurrentUserId, id, AppointmentStatus.Cancelled));
}
