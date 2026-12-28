using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Sna3i.Api.Data;
using Sna3i.Api.Dtos;
using Sna3i.Api.Enums;
using Sna3i.Api.Hubs;
using Sna3i.Api.Models;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

[Authorize]
[ApiController]
[Route("conversations")]
public class ConversationsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IHubContext<ChatHub> _chat;
    private readonly NotificationService _notify;

    public ConversationsController(AppDbContext db, IHubContext<ChatHub> chat, NotificationService notify)
    {
        _db = db;
        _chat = chat;
        _notify = notify;
    }

    /// <summary>GET /conversations — mes conversations (client ou artisan).</summary>
    [HttpGet]
    public async Task<IEnumerable<ConversationDto>> Mine()
    {
        var me = User.GetUserId();
        var blocked = SocialRules.BlockedWith(_db, me);
        return await _db.Conversations
            .Where(c => c.ClientId == me || c.ArtisanId == me)
            .OrderByDescending(c => c.LastMessageAt)
            .Select(c => new ConversationDto(
                c.Id,
                c.ClientId == me ? c.ArtisanId : c.ClientId,
                c.ClientId == me ? c.Artisan.FullName : c.Client.FullName,
                c.ClientId == me ? c.Artisan.AvatarUrl : c.Client.AvatarUrl,
                c.Messages.OrderByDescending(m => m.SentAt)
                    .Select(m => m.Body != "" ? m.Body
                        : m.AttachmentType == "audio" ? "🎤 Message vocal"
                        : m.AttachmentType == "video" ? "🎬 Vidéo"
                        : m.AttachmentType == "location" ? "📍 Position"
                        : m.AttachmentType == "post" ? "🔗 Publication partagée"
                        : m.AttachmentType == "job" ? "📋 Demande de travaux"
                        : m.AttachmentUrl != null ? "📷 Photo" : "").FirstOrDefault(),
                c.LastMessageAt,
                c.Messages.Count(m => m.SenderId != me && m.ReadAt == null))
            {
                IsBlocked = blocked.Contains(c.ClientId == me ? c.ArtisanId : c.ClientId),
                IAmArtisan = c.ArtisanId == me
            })
            .ToListAsync();
    }

    /// <summary>POST /conversations — ouvrir (ou retrouver) une conversation avec un artisan.</summary>
    [HttpPost]
    public async Task<ActionResult<ConversationDto>> Start(StartConversationDto dto)
    {
        var me = User.GetUserId();
        if (me == dto.ArtisanId) return BadRequest("Impossible de se contacter soi-même.");

        var artisan = await _db.Users.Include(u => u.ArtisanProfile)
            .FirstOrDefaultAsync(u => u.Id == dto.ArtisanId);
        if (artisan?.ArtisanProfile is null) return NotFound("Artisan introuvable.");
        if (await SocialRules.IsBlockedEitherWayAsync(_db, me, dto.ArtisanId))
            return StatusCode(StatusCodes.Status403Forbidden, "Vous ne pouvez pas contacter cette personne.");

        var conv = await _db.Conversations
            .FirstOrDefaultAsync(c => c.ClientId == me && c.ArtisanId == dto.ArtisanId);
        if (conv is null)
        {
            conv = new Conversation { ClientId = me, ArtisanId = dto.ArtisanId };
            _db.Conversations.Add(conv);
            await _db.SaveChangesAsync();
        }

        return new ConversationDto(conv.Id, dto.ArtisanId, artisan.FullName, artisan.AvatarUrl, null, conv.LastMessageAt, 0);
    }

    /// <summary>
    /// GET /conversations/{id}/messages?before={messageId}&amp;take=50 — historique paginé
    /// (les plus récents ; « before » charge les plus anciens). Ordre chronologique.
    /// Marque les messages reçus comme lus.
    /// </summary>
    [HttpGet("{id:guid}/messages")]
    public async Task<ActionResult<IEnumerable<MessageDto>>> Messages(Guid id, [FromQuery] Guid? before, [FromQuery] int take = 50)
    {
        var me = User.GetUserId();
        var conv = await _db.Conversations.FindAsync(id);
        if (conv is null) return NotFound();
        if (conv.ClientId != me && conv.ArtisanId != me) return Forbid();
        take = Math.Clamp(take, 1, 100);

        if (before is null)
        {
            var now = DateTime.UtcNow;
            await _db.Messages
                .Where(m => m.ConversationId == id && m.SenderId != me && m.ReadAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(m => m.ReadAt, now));
        }

        var query = _db.Messages.Where(m => m.ConversationId == id);
        if (before is { } b)
        {
            var pivot = await _db.Messages.Where(m => m.Id == b && m.ConversationId == id)
                .Select(m => (DateTime?)m.SentAt).FirstOrDefaultAsync();
            if (pivot is null) return BadRequest("Message de référence introuvable.");
            query = query.Where(m => m.SentAt < pivot);
        }

        var page = await query
            .OrderByDescending(m => m.SentAt)
            .Take(take)
            .Select(m => new MessageDto(m.Id, m.ConversationId, m.SenderId, m.Body, m.SentAt, m.ReadAt, m.AttachmentUrl, m.AttachmentType))
            .ToListAsync();
        page.Reverse();
        return page;
    }

    /// <summary>POST /conversations/{id}/messages — envoyer un message (persisté + diffusé).</summary>
    [HttpPost("{id:guid}/messages")]
    public async Task<ActionResult<MessageDto>> Send(Guid id, SendMessageDto dto)
    {
        var me = User.GetUserId();
        var conv = await _db.Conversations.FindAsync(id);
        if (conv is null) return NotFound();
        if (conv.ClientId != me && conv.ArtisanId != me) return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Body) && string.IsNullOrWhiteSpace(dto.AttachmentUrl))
            return BadRequest("Message vide.");

        var recipient = conv.ClientId == me ? conv.ArtisanId : conv.ClientId;
        if (await SocialRules.IsBlockedEitherWayAsync(_db, me, recipient))
            return StatusCode(StatusCodes.Status403Forbidden, "Vous ne pouvez plus écrire dans cette conversation.");

        // Les cartes « demande de travaux » ne sont créées que par la réponse d'un artisan.
        if (dto.AttachmentType == "job") return BadRequest("Type de pièce jointe non autorisé.");

        // Partage d'une publication en message : AttachmentUrl = id de la publication.
        if (dto.AttachmentType == "post"
            && (!Guid.TryParse(dto.AttachmentUrl, out var postId) || !await _db.Posts.AnyAsync(p => p.Id == postId)))
            return BadRequest("Publication introuvable.");

        var msg = new Message
        {
            ConversationId = id,
            SenderId = me,
            Body = dto.Body ?? "",
            AttachmentUrl = dto.AttachmentUrl,
            AttachmentType = dto.AttachmentType
        };
        _db.Messages.Add(msg);
        conv.LastMessageAt = msg.SentAt;
        await _db.SaveChangesAsync();

        var dtoOut = new MessageDto(msg.Id, id, me, msg.Body, msg.SentAt, null, msg.AttachmentUrl, msg.AttachmentType);
        // Diffusion temps réel aux membres de la conversation (CDC §4.6).
        await _chat.Clients.Group($"conv:{id}").SendAsync("ReceiveMessage", dtoOut);

        // Notification au destinataire (CDC §4.9).
        var senderName = (await _db.Users.FindAsync(me))!.FullName;
        var notifBody = !string.IsNullOrWhiteSpace(dto.Body)
            ? Loc.T("{0} vous a écrit.", senderName)
            : dto.AttachmentType == "audio" ? Loc.T("{0} vous a envoyé un message vocal.", senderName)
            : dto.AttachmentType == "video" ? Loc.T("{0} vous a envoyé une vidéo.", senderName)
            : dto.AttachmentType == "location" ? Loc.T("{0} a partagé sa position.", senderName)
            : dto.AttachmentType == "post" ? Loc.T("{0} vous a envoyé une publication.", senderName)
            : Loc.T("{0} vous a envoyé une photo.", senderName);
        // Notification système façon messagerie : « Asma Daoud » / texte du message, regroupée par conversation.
        LocText pushBody = !string.IsNullOrWhiteSpace(dto.Body) ? new LocText(dto.Body!)
            : dto.AttachmentType switch
            {
                "audio" => "Message vocal", "video" => "Vidéo", "location" => "Position partagée",
                "post" => "Publication", "job" => "Demande de travaux", _ => "Photo"
            };
        await _notify.PushAsync(recipient, NotificationType.Message,
            "Nouveau message", notifBody, $"/messages/{id}",
            new PushOptions(Title: new LocText(senderName), Body: pushBody, Tag: $"msg-{id}", Type: "message", Urgency: "high"));

        return dtoOut;
    }

    // ---------------- DEVIS ----------------

    /// <summary>GET /conversations/{id}/quotes — devis d'une conversation.</summary>
    [HttpGet("{id:guid}/quotes")]
    public async Task<ActionResult<IEnumerable<QuoteDto>>> Quotes(Guid id)
    {
        var me = User.GetUserId();
        var conv = await _db.Conversations.FindAsync(id);
        if (conv is null) return NotFound();
        if (conv.ClientId != me && conv.ArtisanId != me) return Forbid();

        var quotes = await _db.Quotes.Where(q => q.ConversationId == id).Include(q => q.Lines)
            .OrderByDescending(q => q.CreatedAt).ToListAsync();
        return quotes.Select(QuoteMapper.ToDto).ToList();
    }

    /// <summary>
    /// POST /conversations/{id}/quotes — l'artisan crée un devis : lignes (quantité × prix unitaire HT),
    /// TVA, validité, acompte, conditions. Rattaché à la demande de travaux de la conversation s'il y en a une.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPost("{id:guid}/quotes")]
    public async Task<ActionResult<QuoteDto>> CreateQuote(Guid id, CreateQuoteDto dto)
    {
        var me = User.GetUserId();
        var conv = await _db.Conversations.FindAsync(id);
        if (conv is null) return NotFound();
        if (conv.ArtisanId != me) return Forbid(); // seul l'artisan de la conv crée un devis
        if (await SocialRules.IsBlockedEitherWayAsync(_db, me, conv.ClientId))
            return StatusCode(StatusCodes.Status403Forbidden, "Vous ne pouvez plus écrire dans cette conversation.");
        if (!new[] { 0m, 7m, 13m, 19m }.Contains(dto.VatRate))
            return BadRequest("Taux de TVA invalide (0, 7, 13 ou 19 %).");

        var lines = new List<QuoteLine>();
        var order = 0;
        foreach (var l in dto.Lines)
        {
            if (string.IsNullOrWhiteSpace(l.Label)) return BadRequest("Chaque ligne doit avoir un libellé.");
            var qty = l.Quantity <= 0 ? 1 : l.Quantity;
            var unit = l.UnitPrice > 0 ? l.UnitPrice : l.Amount / qty;
            var amount = Math.Round(qty * unit, 2);
            if (amount < 0 || amount > 10_000_000) return BadRequest("Montant de ligne invalide.");
            lines.Add(new QuoteLine
            {
                Label = l.Label.Trim(), Quantity = qty, UnitPrice = Math.Round(unit, 2), Amount = amount,
                Unit = string.IsNullOrWhiteSpace(l.Unit) ? null : l.Unit.Trim(), SortOrder = order++
            });
        }
        var sub = lines.Sum(l => l.Amount);
        if (sub <= 0) return BadRequest("Le total du devis doit être supérieur à 0.");

        // Demande de travaux liée : celle indiquée, sinon la dernière à laquelle l'artisan a répondu ici.
        Guid? jobId = null;
        if (dto.JobRequestId is { } jr)
            jobId = await _db.JobRequestResponses.AnyAsync(r => r.JobRequestId == jr && r.ArtisanId == me && r.ConversationId == id) ? jr : null;
        jobId ??= await _db.JobRequestResponses
            .Where(r => r.ConversationId == id && r.ArtisanId == me && r.JobRequest.Status == JobRequestStatus.Open)
            .OrderByDescending(r => r.CreatedAt).Select(r => (Guid?)r.JobRequestId).FirstOrDefaultAsync();

        var year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var count = await _db.Quotes.CountAsync(q => q.ArtisanId == me && q.CreatedAt >= yearStart);

        var quote = new Quote
        {
            ConversationId = id,
            ArtisanId = me,
            Reference = $"D{year}-{count + 1:0000}",
            Title = dto.Title.Trim(),
            VatRate = dto.VatRate,
            Total = sub + Math.Round(sub * dto.VatRate / 100m, 2),
            ValidUntil = dto.ValidDays > 0 ? DateTime.UtcNow.Date.AddDays(dto.ValidDays + 1).AddSeconds(-1) : null,
            DepositPercent = dto.DepositPercent,
            Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
            JobRequestId = jobId,
            Lines = lines
        };
        _db.Quotes.Add(quote);
        conv.LastMessageAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        var outDto = QuoteMapper.ToDto(quote);
        await _chat.Clients.Group($"conv:{id}").SendAsync("ReceiveQuote", outDto);
        await _notify.PushAsync(conv.ClientId, NotificationType.Quote,
            "Nouveau devis", Loc.T("{0} — {1} DT", quote.Title, quote.Total.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture)), $"/messages/{id}");

        return outDto;
    }

    /// <summary>GET /quotes/{quoteId} — devis complet (parties et coordonnées) pour le PDF.</summary>
    [HttpGet("/quotes/{quoteId:guid}")]
    public async Task<ActionResult<QuoteDocumentDto>> QuoteDocument(Guid quoteId)
    {
        var me = User.GetUserId();
        var q = await _db.Quotes.Include(x => x.Lines)
            .Include(x => x.Conversation).ThenInclude(c => c.Client).ThenInclude(u => u.City)
            .Include(x => x.Artisan).ThenInclude(u => u.City)
            .FirstOrDefaultAsync(x => x.Id == quoteId);
        if (q is null) return NotFound();
        if (q.Conversation.ClientId != me && q.ArtisanId != me) return Forbid();

        var trades = await _db.ArtisanTrades.Where(t => t.ArtisanProfileUserId == q.ArtisanId)
            .Select(t => t.Trade.Name).ToArrayAsync();
        var verified = await _db.ArtisanProfiles.Where(p => p.UserId == q.ArtisanId).Select(p => p.IsVerified).FirstOrDefaultAsync();
        return new QuoteDocumentDto(QuoteMapper.ToDto(q),
            q.Artisan.FullName, q.Artisan.City?.Name,
            q.Artisan.PhoneNumberConfirmed ? q.Artisan.PhoneNumber : null, q.Artisan.Email,
            trades, verified,
            q.Conversation.Client.FullName, q.Conversation.Client.City?.Name);
    }

    /// <summary>PUT /quotes/{quoteId} — le client accepte ou refuse (impossible d'accepter un devis expiré).</summary>
    [HttpPut("/quotes/{quoteId:guid}")]
    public async Task<IActionResult> RespondQuote(Guid quoteId, RespondQuoteDto dto)
    {
        var me = User.GetUserId();
        var quote = await _db.Quotes.Include(q => q.Conversation)
            .FirstOrDefaultAsync(q => q.Id == quoteId);
        if (quote is null) return NotFound();
        if (quote.Conversation.ClientId != me) return Forbid(); // seul le client répond
        if (quote.Status != QuoteStatus.Pending) return BadRequest("Devis déjà traité.");
        if (dto.Accept && QuoteMapper.IsExpired(quote))
            return BadRequest("Ce devis a expiré. Demandez à l'artisan de vous en envoyer un nouveau.");

        quote.Status = dto.Accept ? QuoteStatus.Accepted : QuoteStatus.Rejected;
        quote.RespondedAt = DateTime.UtcNow;

        // Devis accepté sur une demande de travaux : la demande est attribuée à cet artisan.
        if (dto.Accept && quote.JobRequestId is { } jobId)
        {
            var job = await _db.JobRequests.FindAsync(jobId);
            if (job is not null && job.Status == JobRequestStatus.Open)
            {
                job.Status = JobRequestStatus.Assigned;
                job.AssignedArtisanId = quote.ArtisanId;
            }
        }
        await _db.SaveChangesAsync();

        await _chat.Clients.Group($"conv:{quote.ConversationId}")
            .SendAsync("QuoteUpdated", quoteId, quote.Status);
        var clientName = (await _db.Users.FindAsync(me))!.FullName;
        await _notify.PushAsync(quote.ArtisanId, NotificationType.Quote,
            dto.Accept ? "Devis accepté ✅" : "Devis refusé",
            Loc.T("{0} — {1}", clientName, quote.Title), $"/messages/{quote.ConversationId}");

        return NoContent();
    }

    /// <summary>
    /// PUT /quotes/{quoteId}/progress — l'artisan fait avancer un devis accepté :
    /// travaux en cours (3) puis terminés (4). À la fin, le client est invité à laisser un avis vérifié.
    /// </summary>
    [Authorize(Roles = Roles.Artisan)]
    [HttpPut("/quotes/{quoteId:guid}/progress")]
    public async Task<IActionResult> Progress(Guid quoteId, QuoteProgressDto dto)
    {
        var me = User.GetUserId();
        var quote = await _db.Quotes.Include(q => q.Conversation).FirstOrDefaultAsync(q => q.Id == quoteId);
        if (quote is null) return NotFound();
        if (quote.ArtisanId != me) return Forbid();

        var ok = (quote.Status, dto.Status) switch
        {
            (QuoteStatus.Accepted, QuoteStatus.InProgress) => true,
            (QuoteStatus.Accepted, QuoteStatus.Completed) => true,
            (QuoteStatus.InProgress, QuoteStatus.Completed) => true,
            _ => false
        };
        if (!ok) return BadRequest("Ce changement de statut n'est pas possible.");

        var now = DateTime.UtcNow;
        quote.Status = dto.Status;
        if (dto.Status == QuoteStatus.InProgress) quote.StartedAt = now;
        if (dto.Status == QuoteStatus.Completed)
        {
            quote.StartedAt ??= now;
            quote.CompletedAt = now;
            if (quote.JobRequestId is { } jobId)
                await _db.JobRequests.Where(j => j.Id == jobId && j.Status != JobRequestStatus.Closed)
                    .ExecuteUpdateAsync(s => s.SetProperty(j => j.Status, JobRequestStatus.Closed).SetProperty(j => j.ClosedAt, now));
        }
        await _db.SaveChangesAsync();

        await _chat.Clients.Group($"conv:{quote.ConversationId}").SendAsync("QuoteUpdated", quoteId, quote.Status);
        var artisanName = (await _db.Users.FindAsync(me))!.FullName;
        if (dto.Status == QuoteStatus.InProgress)
            await _notify.PushAsync(quote.Conversation.ClientId, NotificationType.Quote,
                "Travaux commencés 🔨", Loc.T("{0} a démarré : {1}", artisanName, quote.Title), $"/messages/{quote.ConversationId}");
        else
        {
            var reviewed = await _db.Reviews.AnyAsync(r => r.ArtisanId == me && r.ClientId == quote.Conversation.ClientId);
            await _notify.PushAsync(quote.Conversation.ClientId, NotificationType.Review,
                "Travaux terminés ✅",
                reviewed ? Loc.T("{0} a terminé : {1}", artisanName, quote.Title) : Loc.T("{0} a terminé « {1} ». Donnez votre avis !", artisanName, quote.Title),
                reviewed ? $"/messages/{quote.ConversationId}" : $"/artisans/{me}?avis=1");
        }
        return NoContent();
    }
}
