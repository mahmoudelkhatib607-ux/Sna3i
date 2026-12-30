using Microsoft.EntityFrameworkCore;
using YedPro.Application.Messaging.Queries;

namespace YedPro.Infrastructure.Persistence.Queries.Messaging;

internal sealed class GetMyConversationsHandler(AppDbContext db)
    : IQueryHandler<GetMyConversationsQuery, IReadOnlyList<ConversationDto>>
{
    public async Task<Result<IReadOnlyList<ConversationDto>>> Handle(GetMyConversationsQuery query, CancellationToken ct)
    {
        var me = query.UserId;
        var blocked = SocialRules.BlockedWith(db, me);
        var conversations = await db.Conversations
            .Where(c => c.ClientId == me || c.ArtisanId == me)
            .OrderByDescending(c => c.LastMessageAt)
            .Select(c => new ConversationDto(
                c.Id,
                c.ClientId == me ? c.ArtisanId : c.ClientId,
                c.ClientId == me ? c.Artisan.FullName : c.Client.FullName,
                c.ClientId == me ? c.Artisan.AvatarUrl : c.Client.AvatarUrl,
                // Aperçu du dernier message : son texte, sinon le type de sa pièce jointe.
                // DataLength et non « != "" » : pour SQL Server, un texte fait seulement d'émojis est égal au texte vide.
                c.Messages.OrderByDescending(m => m.SentAt)
                    .Select(m => EF.Functions.DataLength(m.Body) > 0 ? m.Body
                        : m.AttachmentType == "audio" ? "🎤 Message vocal"
                        : m.AttachmentType == "video" ? "🎬 Vidéo"
                        : m.AttachmentType == "location" ? "📍 Position"
                        : m.AttachmentType == "post" ? "🔗 Publication partagée"
                        : m.AttachmentType == "job" ? "📋 Demande de travaux"
                        : m.AttachmentType == "listing" ? "🏷️ Annonce"
                        : m.AttachmentUrl != null ? "📷 Photo" : "").FirstOrDefault(),
                c.LastMessageAt,
                c.Messages.Count(m => m.SenderId != me && m.ReadAt == null))
            {
                IsBlocked = blocked.Contains(c.ClientId == me ? c.ArtisanId : c.ClientId),
                // Le vendeur d'une annonce occupe la place de l'artisan, même s'il n'en est pas un.
                IAmArtisan = c.ArtisanId == me && c.Artisan.ArtisanProfile != null,
                OtherIsArtisan = c.ClientId == me ? c.Artisan.ArtisanProfile != null : c.Client.ArtisanProfile != null,
                LastMessageMine = c.Messages.OrderByDescending(m => m.SentAt).Select(m => m.SenderId == me).FirstOrDefault(),
                LastMessageRead = c.Messages.OrderByDescending(m => m.SentAt)
                    .Select(m => m.SenderId == me && m.ReadAt != null).FirstOrDefault()
            })
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<ConversationDto>>(conversations);
    }
}

internal sealed class GetConversationMessagesHandler(AppDbContext db)
    : IQueryHandler<GetConversationMessagesQuery, IReadOnlyList<MessageDto>>
{
    public async Task<Result<IReadOnlyList<MessageDto>>> Handle(GetConversationMessagesQuery query, CancellationToken ct)
    {
        var conversation = await db.Conversations.AsNoTracking()
            .Where(c => c.Id == query.ConversationId)
            .Select(c => new { c.ClientId, c.ArtisanId })
            .FirstOrDefaultAsync(ct);
        if (conversation is null) return Error.NotFound();
        if (conversation.ClientId != query.UserId && conversation.ArtisanId != query.UserId) return Error.Forbidden();
        var take = Math.Clamp(query.Take, 1, 100);

        var messages = db.Messages.Where(m => m.ConversationId == query.ConversationId);
        if (query.Before is { } before)
        {
            var pivot = await db.Messages.Where(m => m.Id == before && m.ConversationId == query.ConversationId)
                .Select(m => (DateTime?)m.SentAt).FirstOrDefaultAsync(ct);
            if (pivot is null) return MessagingErrors.UnknownReferenceMessage;
            messages = messages.Where(m => m.SentAt < pivot);
        }

        var page = await messages
            .OrderByDescending(m => m.SentAt)
            .Take(take)
            .Select(m => new MessageDto(m.Id, m.ConversationId, m.SenderId, m.Body, m.SentAt, m.ReadAt, m.AttachmentUrl, m.AttachmentType))
            .ToListAsync(ct);
        page.Reverse();
        return Result.Success<IReadOnlyList<MessageDto>>(page);
    }
}

internal sealed class IsConversationMemberHandler(AppDbContext db) : IQueryHandler<IsConversationMemberQuery, bool>
{
    public async Task<Result<bool>> Handle(IsConversationMemberQuery query, CancellationToken ct) =>
        await db.Conversations.AnyAsync(c => c.Id == query.ConversationId
            && (c.ClientId == query.UserId || c.ArtisanId == query.UserId), ct);
}

internal sealed class GetPresenceAudienceHandler(AppDbContext db) : IQueryHandler<GetPresenceAudienceQuery, IReadOnlyList<Guid>>
{
    public async Task<Result<IReadOnlyList<Guid>>> Handle(GetPresenceAudienceQuery query, CancellationToken ct)
    {
        var user = query.UserId;
        var related = await db.Conversations.Where(c => c.ClientId == user || c.ArtisanId == user)
                .Select(c => c.ClientId == user ? c.ArtisanId : c.ClientId)
            .Union(db.Follows.Where(f => f.ArtisanId == user).Select(f => f.FollowerId))
            .Union(db.Follows.Where(f => f.FollowerId == user).Select(f => f.ArtisanId))
            .Except(SocialRules.BlockedWith(db, user))
            .ToListAsync(ct);
        return Result.Success<IReadOnlyList<Guid>>(related);
    }
}

internal sealed class GetCallSetupHandler(AppDbContext db) : IQueryHandler<GetCallSetupQuery, CallSetup>
{
    public async Task<Result<CallSetup>> Handle(GetCallSetupQuery query, CancellationToken ct)
    {
        var me = query.CallerId;
        var conversation = await db.Conversations.AsNoTracking()
            .Where(c => c.Id == query.ConversationId)
            .Select(c => new { c.ClientId, c.ArtisanId })
            .FirstOrDefaultAsync(ct);
        if (conversation is null || (conversation.ClientId != me && conversation.ArtisanId != me)) return Error.Forbidden();
        var other = conversation.ClientId == me ? conversation.ArtisanId : conversation.ClientId;

        if (await SocialRules.IsBlockedEitherWayAsync(db, me, other)) return MessagingErrors.Blocked;
        // Hors ligne mais abonné aux notifications push : l'appel peut sonner sur son téléphone.
        var calleeHasPush = await db.WebPushSubscriptions.AnyAsync(s => s.UserId == other, ct);
        var caller = await db.Users.AsNoTracking()
            .Where(u => u.Id == me)
            .Select(u => new { u.FullName, u.AvatarUrl })
            .FirstOrDefaultAsync(ct);
        return new CallSetup(other, calleeHasPush, caller?.FullName ?? "", caller?.AvatarUrl);
    }
}
