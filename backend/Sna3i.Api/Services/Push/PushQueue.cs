using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;

namespace Sna3i.Api.Services.Push;

/// <summary>Bouton d'une notification système (ex. « Répondre » / « Refuser » pour un appel).</summary>
public sealed record PushAction(string Action, string Title);

/// <summary>
/// Contenu d'une notification push, lu par le service worker (frontend/src/sw.js).
/// Type : "notification" (cloche), "message", "call" (appel entrant), "call-end" (appel pris ou terminé :
/// retire la sonnerie affichée).
/// </summary>
public sealed record PushPayload
{
    public string Type { get; init; } = "notification";
    public string Title { get; init; } = "";
    public string? Body { get; init; }
    /// <summary>Page de l'appli à ouvrir au clic.</summary>
    public string? Url { get; init; }
    /// <summary>Une notification affichée avec le même tag est remplacée.</summary>
    public string? Tag { get; init; }
    public string? Icon { get; init; }
    public string Lang { get; init; } = Langs.Fr;
    public string Dir { get; init; } = "ltr";
    public bool RequireInteraction { get; init; }
    public PushAction[]? Actions { get; init; }
    /// <summary>Appel : adresse pour refuser directement depuis la notification (jeton à durée limitée).</summary>
    public string? DeclineUrl { get; init; }
    public long Ts { get; init; } = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
}

/// <summary>Notification push à envoyer à tous les appareils abonnés d'un utilisateur, dans sa langue.</summary>
public sealed record PushJob(Guid UserId, Func<string, PushPayload> Build, int TtlSeconds = 86400,
    string Urgency = "normal", string? Topic = null);

/// <summary>File d'attente : l'envoi ne ralentit jamais la requête qui le déclenche.</summary>
public class PushQueue
{
    private readonly Channel<PushJob> _channel = Channel.CreateBounded<PushJob>(
        new BoundedChannelOptions(10_000) { FullMode = BoundedChannelFullMode.DropOldest });

    public void Enqueue(PushJob job) => _channel.Writer.TryWrite(job);
    public ChannelReader<PushJob> Reader => _channel.Reader;
}

/// <summary>Envoie les notifications de la file ; supprime les abonnements expirés (404 / 410).</summary>
public class PushDispatcher : BackgroundService
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly PushQueue _queue;
    private readonly WebPushSender _sender;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<PushDispatcher> _log;

    public PushDispatcher(PushQueue queue, WebPushSender sender, IServiceScopeFactory scopes, ILogger<PushDispatcher> log)
    {
        _queue = queue;
        _sender = sender;
        _scopes = scopes;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await foreach (var job in _queue.Reader.ReadAllAsync(stop))
        {
            try { await SendAsync(job, stop); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _log.LogWarning(ex, "Notification push non envoyée à {User}.", job.UserId);
            }
        }
    }

    private async Task SendAsync(PushJob job, CancellationToken ct)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var subs = await db.WebPushSubscriptions.AsNoTracking()
            .Where(s => s.UserId == job.UserId)
            .Select(s => new { s.Id, s.Endpoint, s.P256dh, s.Auth, s.User.Language })
            .ToListAsync(ct);
        if (subs.Count == 0) return;

        var lang = Langs.Normalize(subs[0].Language);
        var payload = JsonSerializer.Serialize(job.Build(lang) with { Lang = lang, Dir = Langs.IsRtl(lang) ? "rtl" : "ltr" }, Json);

        var results = await Task.WhenAll(subs.Select(async s =>
        {
            try
            {
                var (outcome, status) = await _sender.SendAsync(s.Endpoint, s.P256dh, s.Auth, payload,
                    job.TtlSeconds, job.Urgency, job.Topic, ct);
                if (outcome == PushOutcome.Failed)
                    _log.LogWarning("Service push {Host} : réponse {Status}.", new Uri(s.Endpoint).Host, status);
                return (Id: s.Id, Outcome: outcome);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or ArgumentException or FormatException)
            {
                _log.LogWarning(ex, "Service push injoignable ({Host}).", new Uri(s.Endpoint).Host);
                return (Id: s.Id, Outcome: PushOutcome.Failed);
            }
        }));

        var gone = results.Where(r => r.Outcome == PushOutcome.Gone).Select(r => r.Id).ToList();
        if (gone.Count > 0)
            await db.WebPushSubscriptions.Where(s => gone.Contains(s.Id)).ExecuteDeleteAsync(ct);
        var ok = results.Where(r => r.Outcome == PushOutcome.Sent).Select(r => r.Id).ToList();
        if (ok.Count > 0)
        {
            var now = DateTime.UtcNow;
            await db.WebPushSubscriptions.Where(s => ok.Contains(s.Id))
                .ExecuteUpdateAsync(u => u.SetProperty(s => s.LastSuccessAt, now), ct);
        }
    }
}
