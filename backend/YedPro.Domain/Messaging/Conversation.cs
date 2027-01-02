namespace YedPro.Domain.Messaging;

/// <summary>
/// Conversation 1-à-1 entre un client et un artisan (CDC §4.6). Paire unique. Racine de l'agrégat de messagerie :
/// c'est elle qui accepte (ou refuse) un message et trace les appels ; les messages, nombreux, ne sont pas chargés
/// avec elle (chaque message créé est enregistré par le dépôt).
/// </summary>
public sealed class Conversation : AggregateRoot<Guid>
{
    private Conversation() { } // EF Core

    public Guid ClientId { get; private set; }
    public ApplicationUser Client { get; private set; } = null!;

    public Guid ArtisanId { get; private set; }
    public ApplicationUser Artisan { get; private set; } = null!;

    public DateTime CreatedAt { get; private set; }
    public DateTime LastMessageAt { get; private set; }

    public ICollection<Message> Messages { get; private set; } = new List<Message>();
    public ICollection<Quote> Quotes { get; private set; } = new List<Quote>();

    /// <summary>Un client ne peut pas se contacter lui-même (un compte peut être client et artisan).</summary>
    public static Result CanOpen(Guid clientId, Guid artisanId) =>
        clientId == artisanId ? ConversationErrors.SelfContact : Result.Success();

    /// <summary>Le client ouvre une conversation avec un artisan.</summary>
    public static Result<Conversation> Open(Guid clientId, Guid artisanId, DateTime nowUtc)
    {
        var allowed = CanOpen(clientId, artisanId);
        if (allowed.IsFailure) return allowed.Error;

        return new Conversation
        {
            Id = Guid.NewGuid(),
            ClientId = clientId,
            ArtisanId = artisanId,
            CreatedAt = nowUtc,
            LastMessageAt = nowUtc
        };
    }

    public bool IsArtisan(Guid userId) => ArtisanId == userId;
    public bool IsClient(Guid userId) => ClientId == userId;
    public bool HasParticipant(Guid userId) => ClientId == userId || ArtisanId == userId;

    /// <summary>L'interlocuteur d'un participant ; null si <paramref name="userId"/> n'est pas de la conversation.</summary>
    public Guid? OtherParticipantOf(Guid userId) =>
        ClientId == userId ? ArtisanId : ArtisanId == userId ? ClientId : null;

    /// <summary>Remonte la conversation en tête de liste (nouveau message, nouveau devis…).</summary>
    public void RecordActivity(DateTime atUtc) => LastMessageAt = atUtc;

    /// <summary>
    /// Un participant écrit. Règles, dans cet ordre : être participant, message non vide et pas trop long, aucun blocage
    /// entre les deux, pièce jointe permise (pas de fausse carte, fichier de YedPro), publication partagée existante.
    /// Les faits extérieurs à la conversation (blocage, publication, fichier téléversé) sont relevés par l'appelant.
    /// Le message créé doit être enregistré par le dépôt ; la conversation remonte en tête de liste.
    /// </summary>
    public Result<Message> PostMessage(Guid senderId, MessageContent content, bool blockedEitherWay,
        bool sharedPostExists, DateTime nowUtc, bool mediaUploaded = true)
    {
        if (OtherParticipantOf(senderId) is not { } recipientId) return ConversationErrors.NotParticipant;
        if (content.IsEmpty) return ConversationErrors.EmptyMessage;
        if (content.Body.Length > ConversationErrors.MaxBodyLength) return ConversationErrors.MessageTooLong;
        if (blockedEitherWay) return ConversationErrors.Blocked;
        if (!content.IsAttachmentAllowed || (content.IsMedia && !mediaUploaded)) return ConversationErrors.AttachmentNotAllowed;
        if (content.IsSharedPost && !sharedPostExists) return ConversationErrors.SharedPostNotFound;

        var message = Message.Create(Id, senderId, content.Body, content.AttachmentUrl, content.AttachmentType, nowUtc);
        RecordActivity(nowUtc);
        Raise(new MessageSent(message.Id, Id, senderId, recipientId, content, nowUtc));
        return message;
    }

    /// <summary>
    /// Un participant a ouvert la conversation. Les messages, non chargés, sont passés « lus » par le dépôt ;
    /// l'autre participant n'est prévenu que si <paramref name="messagesRead"/> n'est pas nul.
    /// </summary>
    public Result MarkRead(Guid readerId, int messagesRead, DateTime nowUtc)
    {
        if (!HasParticipant(readerId)) return ConversationErrors.NotParticipant;
        if (messagesRead > 0) Raise(new ConversationRead(Id, readerId, nowUtc));
        return Result.Success();
    }

    /// <summary>
    /// Trace un appel terminé (bulle envoyée au nom de l'appelant). Appel manqué : l'appelé sera notifié
    /// si <paramref name="notifyMissed"/>. Le message créé doit être enregistré par le dépôt.
    /// </summary>
    public Message LogCall(Guid callerId, CallLog call, bool notifyMissed, DateTime nowUtc)
    {
        if (OtherParticipantOf(callerId) is not { } calleeId)
            throw new DomainException("L'appelant doit être un participant de la conversation.");

        var message = Message.Create(Id, callerId, call.Body, call.AttachmentUrl, AttachmentTypes.Call, nowUtc);
        RecordActivity(nowUtc);
        Raise(new CallLogged(message.Id, Id, callerId, calleeId, call, notifyMissed, nowUtc));
        return message;
    }

    /// <summary>
    /// L'artisan répond à une demande de travaux du client : carte de la demande, puis son message juste après.
    /// Le temps réel et la notification suivent l'événement de la demande de travaux. Les deux messages
    /// doivent être enregistrés par le dépôt.
    /// </summary>
    public (Message Card, Message Text) AnswerJobRequest(Guid jobRequestId, string message, DateTime nowUtc)
    {
        var card = Message.Create(Id, ArtisanId, "", jobRequestId.ToString(), AttachmentTypes.JobRequest, nowUtc);
        var text = Message.Create(Id, ArtisanId, message, null, null, nowUtc.AddMilliseconds(10));
        RecordActivity(text.SentAt);
        return (card, text);
    }

    /// <summary>
    /// Un participant écrit à l'autre au sujet d'une annonce : carte de l'annonce, puis son message juste après.
    /// Le temps réel et la notification suivent l'événement de l'annonce. Les deux messages doivent être enregistrés par le dépôt.
    /// </summary>
    public (Message Card, Message Text) InquireAbout(Guid buyerId, Guid listingId, string message, DateTime nowUtc)
    {
        if (!HasParticipant(buyerId)) throw new DomainException("L'acheteur doit être un participant de la conversation.");
        var card = Message.Create(Id, buyerId, "", listingId.ToString(), AttachmentTypes.Listing, nowUtc);
        var text = Message.Create(Id, buyerId, message, null, null, nowUtc.AddMilliseconds(10));
        RecordActivity(text.SentAt);
        return (card, text);
    }
}
