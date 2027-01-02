using System.Net;
using Microsoft.EntityFrameworkCore;
using YedPro.Application.Appointments;
using YedPro.Application.Appointments.Commands;

namespace YedPro.Infrastructure.Background;

/// <summary>
/// Rappels de rendez-vous : toutes les minutes, lance le cas d'utilisation <see cref="SendAppointmentRemindersCommand"/>,
/// qui notifie le client et l'artisan 24 h puis 1 h avant chaque rendez-vous confirmé
/// (e-mail en plus pour le rappel de la veille).
/// </summary>
public class AppointmentReminderService : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<AppointmentReminderService> _log;

    public AppointmentReminderService(IServiceScopeFactory scopes, ILogger<AppointmentReminderService> log)
    {
        _scopes = scopes;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        // Laisse l'application finir de démarrer (migrations) avant le premier passage.
        try { await Task.Delay(TimeSpan.FromSeconds(15), stop); } catch (OperationCanceledException) { return; }
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try { await RunOnceAsync(stop); }
            catch (Exception ex) when (ex is not OperationCanceledException) { _log.LogWarning(ex, "Rappels de rendez-vous : échec du passage."); }
        } while (await timer.WaitForNextTickAsync(stop));
    }

    /// <summary>Un passage : les rappels dus sont notés, enregistrés, puis envoyés (notifications, e-mails).</summary>
    public async Task RunOnceAsync(CancellationToken ct = default)
    {
        using var scope = _scopes.CreateScope();
        var dispatcher = scope.ServiceProvider.GetRequiredService<IDispatcher>();
        await dispatcher.Send(new SendAppointmentRemindersCommand(), ct);
    }
}

/// <summary>Adaptateur du port <see cref="IAppointmentReminderMailer"/> : e-mails en français via <see cref="IEmailSender"/>.</summary>
internal sealed class AppointmentReminderMailer(AppDbContext db, IEmailSender mail, ILogger<AppointmentReminderMailer> log)
    : IAppointmentReminderMailer
{
    public async Task SendDayBeforeAsync(Guid clientId, Guid artisanId, DateTime startAt, string? address, CancellationToken ct = default)
    {
        if (!mail.IsAvailable) return;
        var people = await db.Users.AsNoTracking()
            .Where(u => u.Id == clientId || u.Id == artisanId)
            .Select(u => new { u.Id, u.Email, u.FullName })
            .ToDictionaryAsync(u => u.Id, ct);
        if (!people.TryGetValue(clientId, out var client) || !people.TryGetValue(artisanId, out var artisan)) return;

        foreach (var (user, other) in new[] { (client, artisan), (artisan, client) })
        {
            if (string.IsNullOrEmpty(user.Email)) continue;
            var whenFr = TunisTime.Relative(startAt); // e-mails en français
            try
            {
                await mail.SendAsync(user.Email, "Rappel : rendez-vous " + whenFr,
                    $"<p>Bonjour {WebUtility.HtmlEncode(user.FullName)},</p>" +
                    $"<p>Rappel : vous avez rendez-vous avec <b>{WebUtility.HtmlEncode(other.FullName)}</b> {whenFr}.</p>" +
                    (string.IsNullOrWhiteSpace(address) ? "" : $"<p>Adresse : {WebUtility.HtmlEncode(address)}</p>") +
                    "<p>— L'équipe YedPro</p>");
            }
            catch (Exception ex) { log.LogWarning(ex, "Rappel e-mail non envoyé."); }
        }
    }
}
