using YedPro.Domain.Moderation;

namespace YedPro.Domain.Tests.Moderation;

public class ReportTests
{
    private static readonly DateTime Now = new(2026, 12, 29, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid Reporter = Guid.NewGuid();

    private static Report Open(ReportTargetType type = ReportTargetType.Post, Guid? targetId = null) =>
        Report.File(Reporter, type, targetId ?? Guid.NewGuid(), "Spam", null, Now).Value;

    [Fact]
    public void Un_signalement_est_ouvert_avec_motif_et_precisions_nettoyes()
    {
        var target = Guid.NewGuid();
        var report = Report.File(Reporter, ReportTargetType.Comment, target, "  Propos déplacés ", "  Insultes. ", Now).Value;

        Assert.Equal(Reporter, report.ReporterId);
        Assert.Equal(ReportTargetType.Comment, report.TargetType);
        Assert.Equal(target, report.TargetId);
        Assert.Equal("Propos déplacés", report.Reason);
        Assert.Equal("Insultes.", report.Details);
        Assert.Equal(ReportStatus.Open, report.Status);
        Assert.True(report.IsOpen);
        Assert.Equal(Now, report.CreatedAt);
        Assert.Null(report.ResolvedAt);
        Assert.NotEqual(Guid.Empty, report.Id);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Des_precisions_vides_ne_sont_pas_gardees(string? details)
    {
        var report = Report.File(Reporter, ReportTargetType.Post, Guid.NewGuid(), "Spam", details, Now).Value;
        Assert.Null(report.Details);
    }

    [Fact]
    public void Un_type_de_cible_inconnu_est_refuse()
    {
        var result = Report.File(Reporter, (ReportTargetType)7, Guid.NewGuid(), "Spam", null, Now);
        Assert.Equal(ReportErrors.UnknownTargetType, result.Error);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void Le_motif_est_obligatoire(string? reason)
    {
        var result = Report.File(Reporter, ReportTargetType.Post, Guid.NewGuid(), reason, null, Now);
        Assert.Equal(ReportErrors.ReasonRequired, result.Error);
    }

    [Fact]
    public void Le_type_est_verifie_avant_le_motif()
    {
        var result = Report.File(Reporter, (ReportTargetType)7, Guid.NewGuid(), "", null, Now);
        Assert.Equal(ReportErrors.UnknownTargetType, result.Error);
    }

    [Fact]
    public void On_ne_se_signale_pas_soi_meme()
    {
        var result = Report.File(Reporter, ReportTargetType.User, Reporter, "Test", null, Now);
        Assert.Equal(ErrorType.NotFound, result.Error.Type);
        Assert.Null(result.Error.Message);
    }

    [Fact]
    public void Le_motif_est_verifie_avant_le_signalement_de_soi_meme()
    {
        var result = Report.File(Reporter, ReportTargetType.User, Reporter, " ", null, Now);
        Assert.Equal(ReportErrors.ReasonRequired, result.Error);
    }

    [Theory]
    [InlineData(ReportTargetType.Post, "dismiss", ReportDecision.Dismiss)]
    [InlineData(ReportTargetType.Post, "delete", ReportDecision.DeleteContent)]
    [InlineData(ReportTargetType.Comment, "delete", ReportDecision.DeleteContent)]
    [InlineData(ReportTargetType.JobRequest, "delete", ReportDecision.DeleteContent)]
    [InlineData(ReportTargetType.Story, "delete", ReportDecision.DeleteContent)]
    [InlineData(ReportTargetType.Comment, "suspend", ReportDecision.SuspendAuthor)]
    [InlineData(ReportTargetType.User, "suspend", ReportDecision.SuspendAuthor)]
    [InlineData(ReportTargetType.User, "dismiss", ReportDecision.Dismiss)]
    public void L_administrateur_choisit_une_mesure(ReportTargetType type, string action, ReportDecision expected)
    {
        Assert.Equal(expected, Open(type).Decide(action).Value);
    }

    [Theory]
    [InlineData("bannir")]
    [InlineData("Dismiss")]
    [InlineData("")]
    [InlineData(null)]
    public void Une_action_inconnue_est_refusee(string? action)
    {
        Assert.Equal(ReportErrors.UnknownAction, Open().Decide(action).Error);
    }

    [Fact]
    public void Un_compte_ne_se_supprime_pas()
    {
        Assert.Equal(ReportErrors.UnknownAction, Open(ReportTargetType.User).Decide("delete").Error);
    }

    [Fact]
    public void Un_rejet_clot_le_signalement_comme_rejete()
    {
        var report = Open();
        var later = Now.AddHours(2);

        report.Close(ReportDecision.Dismiss, later);

        Assert.Equal(ReportStatus.Dismissed, report.Status);
        Assert.Equal(later, report.ResolvedAt);
        Assert.False(report.IsOpen);
    }

    [Theory]
    [InlineData(ReportDecision.DeleteContent)]
    [InlineData(ReportDecision.SuspendAuthor)]
    public void Une_mesure_prise_clot_le_signalement_comme_traite(ReportDecision decision)
    {
        var report = Open();
        report.Close(decision, Now);
        Assert.Equal(ReportStatus.Resolved, report.Status);
    }

    [Fact]
    public void Un_signalement_ne_se_clot_qu_une_fois()
    {
        var report = Open();
        report.Close(ReportDecision.Dismiss, Now);

        Assert.Throws<DomainException>(() => report.Close(ReportDecision.DeleteContent, Now.AddMinutes(1)));
        Assert.Equal(ReportStatus.Dismissed, report.Status);
        Assert.Equal(Now, report.ResolvedAt);
    }
}
