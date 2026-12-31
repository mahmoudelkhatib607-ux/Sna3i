using YedPro.Domain.Moderation;
using YedPro.Domain.Users;

namespace YedPro.Domain.Tests.Moderation;

public class BroadcastTests
{
    private static readonly DateTime Now = new(2026, 12, 31, 10, 0, 0, DateTimeKind.Utc);
    private static readonly BroadcastAudience Everyone = new(null, null, null);

    private static Result<Broadcast> Send(string? title = " Nouveau ", string? body = "Bonjour", string? titleAr = null, string? bodyAr = null,
        BroadcastAudience? audience = null, int recipients = 3) =>
        Broadcast.Send(Guid.NewGuid(), title, body, titleAr, bodyAr, audience ?? Everyone, recipients, Now);

    [Fact]
    public void Un_message_envoye_est_nettoye_et_annonce()
    {
        var sent = Send().Value;
        Assert.Equal(("Nouveau", "Bonjour", 3), (sent.Title, sent.Body, sent.Recipients));
        Assert.Equal(new BroadcastSent(sent.Id, Now), Assert.Single(sent.GetDomainEvents()));
    }

    [Fact]
    public void Chacun_lit_dans_sa_langue_si_l_arabe_est_ecrit()
    {
        var both = Send(titleAr: "جديد", bodyAr: "مرحبا").Value;
        Assert.Equal(("جديد", "مرحبا"), both.TextFor("aeb"));
        Assert.Equal(("Nouveau", "Bonjour"), both.TextFor("fr"));
        Assert.Equal(("Nouveau", "Bonjour"), Send().Value.TextFor("ar"));
    }

    [Fact]
    public void Un_message_incomplet_ou_sans_destinataire_est_refuse()
    {
        Assert.Equal(BroadcastErrors.TextRequired, Send(body: " ").Error);
        Assert.Equal(BroadcastErrors.ArabicIncomplete, Send(titleAr: "جديد").Error);
        Assert.Equal(BroadcastErrors.TooLong, Send(title: new string('x', 81)).Error);
        Assert.Equal(BroadcastErrors.NoRecipient, Send(recipients: 0).Error);
        Assert.Equal(BroadcastErrors.UnknownAudience, Send(audience: new(Roles.Admin, null, null)).Error);
        Assert.Equal(BroadcastErrors.UnknownAudience, Send(audience: new(Roles.Client, 1, null)).Error);
    }
}
