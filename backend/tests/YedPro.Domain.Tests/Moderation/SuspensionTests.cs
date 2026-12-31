using YedPro.Domain.Common;
using YedPro.Domain.Moderation;
using YedPro.Domain.Users;

namespace YedPro.Domain.Tests.Moderation;

public class SuspensionTests
{
    private static readonly DateTime Now = new(2026, 12, 29, 10, 0, 0, DateTimeKind.Utc);
    private readonly Guid _admin = Guid.NewGuid();
    private readonly Guid _user = Guid.NewGuid();

    [Fact]
    public void Une_suspension_garde_le_motif_l_auteur_et_la_date()
    {
        var s = Suspension.Decide(_user, false, _admin, "  Faux profil ", Now).Value;
        Assert.Equal((_user, _admin, "Faux profil", Now, true), (s.UserId, s.SuspendedById, s.Reason, s.SuspendedAt, s.IsActive));
    }

    [Fact]
    public void Un_administrateur_ne_se_suspend_pas_lui_meme() =>
        Assert.Equal(ReportErrors.CannotSuspendSelf, Suspension.Decide(_admin, true, _admin, "Test", Now).Error);

    [Fact]
    public void Un_administrateur_ne_suspend_pas_un_autre_administrateur() =>
        Assert.Equal(ReportErrors.CannotSuspendAdmin, Suspension.Decide(_user, true, _admin, "Test", Now).Error);

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    public void Le_motif_est_obligatoire(string? reason) =>
        Assert.Equal(ReportErrors.SuspensionReasonRequired, Suspension.Decide(_user, false, _admin, reason, Now).Error);

    [Fact]
    public void Un_motif_trop_long_est_coupe() =>
        Assert.Equal(Suspension.MaxReasonLength, Suspension.Decide(_user, false, _admin, new string('x', 900), Now).Value.Reason.Length);

    [Fact]
    public void Une_suspension_se_leve_une_seule_fois()
    {
        var s = Suspension.Decide(_user, false, _admin, "Test", Now).Value;
        s.Lift(_admin, Now.AddDays(1));
        Assert.Equal((false, (Guid?)_admin, (DateTime?)Now.AddDays(1)), (s.IsActive, s.LiftedById, s.LiftedAt));
        Assert.Throws<DomainException>(() => s.Lift(_admin, Now.AddDays(2)));
    }

    [Fact]
    public void Une_suspension_peut_durer_1_7_ou_30_jours()
    {
        Assert.Equal(Now.AddDays(7), Suspension.Decide(_user, false, _admin, "Test", Now, 7).Value.EndsAt);
        Assert.Null(Suspension.Decide(_user, false, _admin, "Test", Now).Value.EndsAt);
        Assert.Equal(ReportErrors.UnknownDuration, Suspension.Decide(_user, false, _admin, "Test", Now, 5).Error);
    }

    [Fact]
    public void Une_suspension_limitee_prend_fin_toute_seule()
    {
        var end = new DateTimeOffset(Now).AddDays(7);
        var user = new ApplicationUser { LockoutEnd = end, SuspendedUntil = end };
        Assert.True(user.IsSuspended(end.AddMinutes(-5)));
        Assert.False(user.IsSuspended(end.AddMinutes(1)));
    }

    [Fact]
    public void Un_verrou_de_quelques_minutes_n_est_pas_une_suspension()
    {
        var now = new DateTimeOffset(Now);
        Assert.False(new ApplicationUser().IsSuspended(now));
        Assert.False(new ApplicationUser { LockoutEnd = now.AddMinutes(10) }.IsSuspended(now));
        Assert.True(new ApplicationUser { LockoutEnd = DateTimeOffset.MaxValue }.IsSuspended(now));
    }
}
