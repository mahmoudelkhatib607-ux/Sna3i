namespace YedPro.Domain.Tests.Messaging;

public class MessageContentTests
{
    [Theory]
    [InlineData("Bonjour", AttachmentTypes.Audio, MessageKind.Text)]
    [InlineData("", AttachmentTypes.Audio, MessageKind.VoiceNote)]
    [InlineData(" ", AttachmentTypes.Video, MessageKind.Video)]
    [InlineData("", AttachmentTypes.Location, MessageKind.Location)]
    [InlineData("", AttachmentTypes.Post, MessageKind.SharedPost)]
    [InlineData("", AttachmentTypes.JobRequest, MessageKind.JobRequest)]
    [InlineData("", AttachmentTypes.Image, MessageKind.Photo)]
    [InlineData("", null, MessageKind.Photo)]
    [InlineData("", AttachmentTypes.Call, MessageKind.Photo)]
    public void La_nature_du_message_vient_du_texte_sinon_de_la_piece_jointe(string body, string? type, MessageKind expected)
    {
        Assert.Equal(expected, MessageContent.Of(body, "/uploads/x", type).Kind);
    }

    [Fact]
    public void Un_message_sans_texte_ni_piece_jointe_est_vide()
    {
        Assert.True(MessageContent.Of(null, null, null).IsEmpty);
        Assert.True(MessageContent.Of("  ", " ", AttachmentTypes.Audio).IsEmpty);
        Assert.False(MessageContent.Of("", "/uploads/a.webm", AttachmentTypes.Audio).IsEmpty);
        Assert.False(MessageContent.Of("ok", null, null).IsEmpty);
    }

    [Fact]
    public void L_identifiant_de_la_publication_partagee_est_lu_dans_la_piece_jointe()
    {
        var postId = Guid.NewGuid();

        Assert.Equal(postId, MessageContent.Of("", postId.ToString(), AttachmentTypes.Post).SharedPostId);
        Assert.Null(MessageContent.Of("", "pas-un-id", AttachmentTypes.Post).SharedPostId);
        Assert.Null(MessageContent.Of("", postId.ToString(), AttachmentTypes.Image).SharedPostId);
    }

    [Fact]
    public void Les_messages_non_lus_sont_ceux_recus_de_l_autre()
    {
        var c = Conversation.Open(Guid.NewGuid(), Guid.NewGuid(), DateTime.UtcNow).Value;
        var now = DateTime.UtcNow;
        var fromArtisan = c.PostMessage(c.ArtisanId, MessageContent.Of("Bonjour", null, null), false, false, now).Value;
        var fromClient = c.PostMessage(c.ClientId, MessageContent.Of("Merci", null, null), false, false, now).Value;
        var elsewhere = Conversation.Open(c.ClientId, Guid.NewGuid(), now).Value
            .PostMessage(c.ClientId, MessageContent.Of("Ailleurs", null, null), false, false, now).Value;

        var unreadByClient = Message.ReceivedUnreadBy(c.Id, c.ClientId).Compile();

        Assert.True(unreadByClient(fromArtisan));
        Assert.False(unreadByClient(fromClient));
        Assert.False(unreadByClient(elsewhere));
    }
}
