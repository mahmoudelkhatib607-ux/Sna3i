using YedPro.Domain.Support;

namespace YedPro.Domain.Tests.Support;

public class SupportRequestTests
{
    private static readonly DateTime Now = new(2026, 12, 31, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid User = Guid.NewGuid();
    private static readonly Guid Staff = Guid.NewGuid();

    private static Result<SupportRequest> Open(Guid? user, string? name = "Ali", string? email = "ali@exemple.tn", string? message = "Aidez-moi", int waiting = 0) =>
        SupportRequest.Open(user, name, email, SupportTopic.Problem, message, waiting, Now);

    [Fact]
    public void Une_demande_attend_une_reponse_puis_se_rouvre_si_on_la_complete()
    {
        var request = Open(User).Value;
        Assert.Equal(SupportStatus.Waiting, request.Status);

        Assert.True(request.ReplyByStaff(Staff, "Voici comment faire", Now.AddHours(1)).IsSuccess);
        Assert.Equal((SupportStatus.Answered, 2), (request.Status, request.Messages.Count));

        request.Close(Now.AddHours(2));
        Assert.True(request.AddByUser(User, "Toujours pareil", Now.AddHours(3)).IsSuccess);
        Assert.Equal((SupportStatus.Waiting, Now.AddHours(3)), (request.Status, request.UpdatedAt));
        Assert.Equal(3, request.GetDomainEvents().Count);
    }

    [Fact]
    public void Une_demande_incomplete_ou_de_trop_est_refusee()
    {
        Assert.Equal(SupportErrors.ContactRequired, Open(null, email: " ").Error);
        Assert.Equal(SupportErrors.MessageRequired, Open(User, message: " ").Error);
        Assert.Equal(SupportErrors.TooLong, Open(User, message: new string('x', 2001)).Error);
        Assert.Equal(SupportErrors.TooManyWaiting, Open(User, waiting: SupportRequest.MaxWaiting).Error);
    }

    [Fact]
    public void Seule_la_personne_complete_sa_demande() =>
        Assert.Equal(SupportErrors.NotFound, Open(User).Value.AddByUser(Guid.NewGuid(), "Bonjour", Now).Error);

    [Fact]
    public void Sans_compte_la_reponse_part_par_e_mail() =>
        Assert.Equal(SupportErrors.AnswerByEmail, Open(null).Value.ReplyByStaff(Staff, "Bonjour", Now).Error);
}
