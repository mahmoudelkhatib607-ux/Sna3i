using YedPro.Domain.Moderation;

namespace YedPro.Domain.Tests.Moderation;

public class AdminActionTests
{
    private static readonly DateTime Now = new(2026, 12, 31, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid Admin = Guid.NewGuid();
    private static readonly Guid User = Guid.NewGuid();

    [Fact]
    public void Une_action_garde_qui_quoi_et_quand_avec_des_textes_nettoyes()
    {
        var action = AdminAction.Record(Admin, AdminActionKind.UserSuspended, User, " Sami ", "  ", " Arnaque ", Now);

        Assert.Equal((Admin, (Guid?)User, AdminActionKind.UserSuspended, Now), (action.AdminId, action.UserId, action.Kind, action.CreatedAt));
        Assert.Equal(("Sami", (string?)null, "Arnaque"), (action.UserName, action.Subject, action.Reason));
        Assert.Empty(action.GetDomainEvents());
    }

    [Fact]
    public void Un_texte_trop_long_est_coupe()
    {
        var action = AdminAction.Record(Admin, AdminActionKind.PostDeleted, User, null, new string('a', 500), null, Now);

        Assert.Equal(AdminAction.MaxSubjectLength, action.Subject!.Length);
        Assert.EndsWith("…", action.Subject);
    }

    [Fact]
    public void Un_avertissement_previent_l_utilisateur()
    {
        var action = AdminAction.Warn(Admin, User, "Sami", false, " Restez poli. ", Now).Value;

        Assert.Equal(AdminActionKind.UserWarned, action.Kind);
        Assert.Equal(new UserWarned(User, "Restez poli.", Now), Assert.Single(action.GetDomainEvents()));
    }

    [Fact]
    public void Un_avertissement_demande_un_motif_et_ne_vise_pas_un_administrateur()
    {
        Assert.Equal(ReportErrors.WarningReasonRequired, AdminAction.Warn(Admin, User, "Sami", false, "  ", Now).Error);
        Assert.Equal(ReportErrors.CannotWarnAdmin, AdminAction.Warn(Admin, User, "Sami", true, "Motif", Now).Error);
        Assert.Equal(ReportErrors.CannotWarnAdmin, AdminAction.Warn(Admin, Admin, "Moi", false, "Motif", Now).Error);
    }
}
