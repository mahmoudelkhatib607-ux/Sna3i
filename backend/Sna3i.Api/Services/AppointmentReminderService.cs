using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Enums;

namespace Sna3i.Api.Services;

/// <summary>
/// Rappels de rendez-vous : toutes les minutes, notifie le client et l'artisan 24 h puis 1 h
/// avant chaque rendez-vous confirmé (e-mail en plus pour le rappel de la veille).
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

    public async Task RunOnceAsync(CancellationToken ct = default)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var notify = scope.ServiceProvider.GetRequiredService<NotificationService>();
        var mail = scope.ServiceProvider.GetRequiredService<EmailSender>();
        var now = DateTime.UtcNow;

        var due = await db.Appointments
            .Where(a => a.Status == AppointmentStatus.Confirmed && a.StartAt > now
                        && ((!a.Reminder24hSent && a.StartAt <= now.AddHours(24)) || (!a.Reminder1hSent && a.StartAt <= now.AddHours(1))))
            .Include(a => a.Artisan).Include(a => a.Client)
            .Take(200).ToListAsync(ct);

        foreach (var a in due)
        {
            var soon = a.StartAt <= now.AddHours(1);
            var when = Loc.RelativeDate(a.StartAt);
            LocText title = soon ? "Rendez-vous dans moins d'une heure" : "Rappel de rendez-vous";
            await notify.PushAsync(a.ClientId, NotificationType.Appointment, title,
                Loc.T("Avec {0}, {1}.", a.Artisan.FullName, when), "/agenda");
            await notify.PushAsync(a.ArtisanId, NotificationType.Appointment, title,
                string.IsNullOrWhiteSpace(a.Address)
                    ? Loc.T("Avec {0}, {1}.", a.Client.FullName, when)
                    : Loc.T("Avec {0}, {1} — {2}.", a.Client.FullName, when, a.Address), "/agenda");

            if (!soon)
            {
                foreach (var (user, other) in new[] { (a.Client, a.Artisan), (a.Artisan, a.Client) })
                {
                    if (string.IsNullOrEmpty(user.Email)) continue;
                    var whenFr = TunisTime.Relative(a.StartAt); // e-mails en français
                    try
                    {
                        await mail.SendAsync(user.Email, "Rappel : rendez-vous " + whenFr,
                            $"<p>Bonjour {System.Net.WebUtility.HtmlEncode(user.FullName)},</p>" +
                            $"<p>Rappel : vous avez rendez-vous avec <b>{System.Net.WebUtility.HtmlEncode(other.FullName)}</b> {whenFr}.</p>" +
                            (string.IsNullOrWhiteSpace(a.Address) ? "" : $"<p>Adresse : {System.Net.WebUtility.HtmlEncode(a.Address)}</p>") +
                            "<p>— L'équipe Sna3i</p>");
                    }
                    catch (Exception ex) { _log.LogWarning(ex, "Rappel e-mail non envoyé."); }
                }
            }

            a.Reminder24hSent = true;
            if (soon) a.Reminder1hSent = true;
        }
        if (due.Count > 0) await db.SaveChangesAsync(ct);
    }
}
