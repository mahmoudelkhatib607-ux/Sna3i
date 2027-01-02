namespace YedPro.Domain.Tests.Messaging;

public class ConversationTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);

    private static Conversation NewConversation() =>
        Conversation.Open(Guid.NewGuid(), Guid.NewGuid(), Now.AddDays(-3)).Value;

    private static Result<Message> Post(Conversation c, Guid sender, string? body = "Bonjour", string? url = null,
        string? type = null, bool blocked = false, bool postExists = false, bool uploaded = true) =>
        c.PostMessage(sender, MessageContent.Of(body, url, type), blocked, postExists, Now, uploaded);

    [Fact]
    public void Un_client_ouvre_une_conversation_avec_un_artisan()
    {
        var client = Guid.NewGuid();
        var artisan = Guid.NewGuid();

        var conversation = Conversation.Open(client, artisan, Now).Value;

        Assert.NotEqual(Guid.Empty, conversation.Id);
        Assert.True(conversation.IsClient(client));
        Assert.True(conversation.IsArtisan(artisan));
        Assert.Equal(Now, conversation.CreatedAt);
        Assert.Equal(Now, conversation.LastMessageAt);
        Assert.Empty(conversation.GetDomainEvents());
    }

    [Fact]
    public void Lire_des_messages_previent_l_autre_participant()
    {
        var c = NewConversation();

        Assert.True(c.MarkRead(c.ClientId, 2, Now).IsSuccess);

        Assert.Equal(new ConversationRead(c.Id, c.ClientId, Now), Assert.Single(c.GetDomainEvents()));
    }

    [Fact]
    public void Rouvrir_une_conversation_deja_lue_ne_previent_personne()
    {
        var c = NewConversation();

        Assert.True(c.MarkRead(c.ArtisanId, 0, Now).IsSuccess);
        Assert.Equal(ConversationErrors.NotParticipant, c.MarkRead(Guid.NewGuid(), 1, Now).Error);

        Assert.Empty(c.GetDomainEvents());
    }

    [Fact]
    public void On_ne_peut_pas_se_contacter_soi_meme()
    {
        var me = Guid.NewGuid();

        Assert.Equal(ConversationErrors.SelfContact, Conversation.CanOpen(me, me).Error);
        Assert.Equal(ConversationErrors.SelfContact, Conversation.Open(me, me, Now).Error);
        Assert.True(Conversation.CanOpen(me, Guid.NewGuid()).IsSuccess);
    }

    [Fact]
    public void L_interlocuteur_est_l_autre_participant()
    {
        var c = NewConversation();

        Assert.Equal(c.ArtisanId, c.OtherParticipantOf(c.ClientId));
        Assert.Equal(c.ClientId, c.OtherParticipantOf(c.ArtisanId));
        Assert.Null(c.OtherParticipantOf(Guid.NewGuid()));
    }

    [Fact]
    public void Un_participant_envoie_un_message()
    {
        var c = NewConversation();

        var message = Post(c, c.ClientId, body: "Bonjour, pouvez-vous passer ?").Value;

        Assert.Equal(c.Id, message.ConversationId);
        Assert.Equal(c.ClientId, message.SenderId);
        Assert.Equal("Bonjour, pouvez-vous passer ?", message.Body);
        Assert.Equal(Now, message.SentAt);
        Assert.Null(message.ReadAt);
        Assert.Equal(Now, c.LastMessageAt); // la conversation remonte en tête de liste

        var sent = Assert.IsType<MessageSent>(Assert.Single(c.GetDomainEvents()));
        Assert.Equal(message.Id, sent.MessageId);
        Assert.Equal(c.ArtisanId, sent.RecipientId);
        Assert.Equal(MessageKind.Text, sent.Content.Kind);
    }

    [Fact]
    public void Le_texte_est_garde_tel_quel_et_une_piece_jointe_seule_suffit()
    {
        var c = NewConversation();

        var photo = Post(c, c.ArtisanId, body: null, url: "/uploads/2026/12/a.png").Value;
        var padded = Post(c, c.ArtisanId, body: "  ok  ").Value;

        Assert.Equal("", photo.Body);
        Assert.Equal("/uploads/2026/12/a.png", photo.AttachmentUrl);
        Assert.Null(photo.AttachmentType);
        Assert.Equal("  ok  ", padded.Body);
    }

    [Fact]
    public void Un_tiers_ne_peut_pas_ecrire_meme_un_message_vide()
    {
        var c = NewConversation();

        Assert.Equal(ConversationErrors.NotParticipant, Post(c, Guid.NewGuid(), body: " ", blocked: true).Error);
        Assert.Equal(Now.AddDays(-3), c.LastMessageAt);
        Assert.Empty(c.GetDomainEvents());
    }

    [Fact]
    public void Un_message_vide_est_refuse_avant_le_blocage()
    {
        var c = NewConversation();

        Assert.Equal(ConversationErrors.EmptyMessage, Post(c, c.ClientId, body: "   ", url: " ", blocked: true).Error);
    }

    [Fact]
    public void Le_blocage_est_verifie_avant_le_type_de_piece_jointe()
    {
        var c = NewConversation();

        Assert.Equal(ConversationErrors.Blocked,
            Post(c, c.ArtisanId, body: "", url: Guid.NewGuid().ToString(), type: AttachmentTypes.JobRequest, blocked: true).Error);
        Assert.Equal(ConversationErrors.Blocked, Post(c, c.ClientId, blocked: true).Error);
        Assert.Empty(c.GetDomainEvents());
    }

    [Fact]
    public void Une_fausse_carte_demande_de_travaux_est_refusee()
    {
        var c = NewConversation();

        Assert.Equal(ConversationErrors.AttachmentNotAllowed,
            Post(c, c.ClientId, body: "", url: Guid.NewGuid().ToString(), type: AttachmentTypes.JobRequest).Error);
    }

    [Theory]
    [InlineData("audio|missed", AttachmentTypes.Call)] // un appel n'est noté que par l'application
    [InlineData("/uploads/a.png", "html")]
    [InlineData("javascript:alert(1)", AttachmentTypes.Location)]
    [InlineData("91,10", AttachmentTypes.Location)]
    [InlineData("36.8", AttachmentTypes.Location)]
    public void Une_piece_jointe_inattendue_est_refusee(string url, string type)
    {
        var c = NewConversation();

        Assert.Equal(ConversationErrors.AttachmentNotAllowed, Post(c, c.ClientId, body: "", url: url, type: type).Error);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(AttachmentTypes.Image)]
    [InlineData(AttachmentTypes.Audio)]
    [InlineData(AttachmentTypes.Video)]
    public void Une_photo_un_vocal_ou_une_video_doit_etre_un_fichier_de_YedPro(string? type)
    {
        var c = NewConversation();

        Assert.Equal(ConversationErrors.AttachmentNotAllowed,
            Post(c, c.ClientId, body: "", url: "https://exemple.test/a.png", type: type, uploaded: false).Error);
        Assert.True(Post(c, c.ClientId, body: "", url: "/uploads/a.png", type: type).IsSuccess);
        Assert.True(Post(c, c.ClientId, body: "Bonjour", type: type, uploaded: false).IsSuccess); // texte seul
    }

    [Fact]
    public void Une_position_ne_contient_que_des_coordonnees()
    {
        var c = NewConversation();

        Assert.Equal("36.806500,-10.181500", Post(c, c.ClientId, body: "", url: "36.806500,-10.181500", type: AttachmentTypes.Location).Value.AttachmentUrl);
    }

    [Fact]
    public void Un_message_geant_est_refuse()
    {
        var c = NewConversation();

        Assert.True(Post(c, c.ClientId, body: new string('x', ConversationErrors.MaxBodyLength)).IsSuccess);
        Assert.Equal(ConversationErrors.MessageTooLong, Post(c, c.ClientId, body: new string('x', ConversationErrors.MaxBodyLength + 1)).Error);
    }

    [Fact]
    public void Une_publication_partagee_doit_exister()
    {
        var c = NewConversation();
        var postId = Guid.NewGuid().ToString();

        Assert.Equal(ConversationErrors.SharedPostNotFound,
            Post(c, c.ClientId, body: "", url: "pas-un-id", type: AttachmentTypes.Post).Error);
        Assert.Equal(ConversationErrors.SharedPostNotFound,
            Post(c, c.ClientId, body: "", url: postId, type: AttachmentTypes.Post, postExists: false).Error);

        var shared = Post(c, c.ClientId, body: "", url: postId, type: AttachmentTypes.Post, postExists: true).Value;
        Assert.Equal(postId, shared.AttachmentUrl);
        Assert.Equal(AttachmentTypes.Post, shared.AttachmentType);
    }

    [Fact]
    public void Un_appel_manque_est_trace_au_nom_de_l_appelant()
    {
        var c = NewConversation();

        var message = c.LogCall(c.ClientId, CallLog.Missed("video"), notifyMissed: true, Now);

        Assert.Equal(c.ClientId, message.SenderId);
        Assert.Equal("Appel vidéo manqué", message.Body);
        Assert.Equal(AttachmentTypes.Call, message.AttachmentType);
        Assert.Equal("video|missed", message.AttachmentUrl);
        Assert.Equal(Now, c.LastMessageAt);

        var logged = Assert.IsType<CallLogged>(Assert.Single(c.GetDomainEvents()));
        Assert.Equal(c.ArtisanId, logged.CalleeId);
        Assert.True(logged.Call.IsMissed);
        Assert.True(logged.NotifyMissed);
    }

    [Fact]
    public void Un_appel_decroche_est_trace_avec_sa_duree()
    {
        var c = NewConversation();

        var message = c.LogCall(c.ArtisanId, CallLog.Answered("audio", Now.AddSeconds(-155.7), Now), notifyMissed: true, Now);

        Assert.Equal("Appel vocal · 2:35", message.Body);
        Assert.Equal("audio|155", message.AttachmentUrl);
        var logged = Assert.IsType<CallLogged>(Assert.Single(c.GetDomainEvents()));
        Assert.Equal(c.ClientId, logged.CalleeId);
        Assert.False(logged.Call.IsMissed);
    }

    [Fact]
    public void Seul_un_participant_peut_etre_l_appelant()
    {
        var c = NewConversation();

        Assert.Throws<DomainException>(() => c.LogCall(Guid.NewGuid(), CallLog.Missed("audio"), true, Now));
    }

    [Fact]
    public void Les_evenements_sont_consommes_une_fois()
    {
        var c = NewConversation();
        Post(c, c.ClientId);

        c.ClearDomainEvents();

        Assert.Empty(c.GetDomainEvents());
    }
}
