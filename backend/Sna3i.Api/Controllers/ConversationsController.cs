using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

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
}
