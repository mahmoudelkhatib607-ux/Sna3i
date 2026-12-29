using YedPro.Domain.Common;
using YedPro.Domain.Users;

namespace YedPro.Domain.Tests.Users;

public class AccountTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 29, 10, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData("22 123 456", "+21622123456")]
    [InlineData("+216 22123456", "+21622123456")]
    [InlineData("0021671234567", "+21671234567")]
    public void Un_numero_tunisien_est_normalise(string input, string expected) =>
        Assert.Equal(expected, TunisianPhone.Parse(input)!.Value);

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("12 345 678")]
    [InlineData("2212345")]
    [InlineData("+33 6 12 34 56 78")]
    public void Un_numero_invalide_est_refuse(string? input) => Assert.Null(TunisianPhone.Parse(input));

    [Fact]
    public void Une_suspension_est_annoncee_comme_telle_et_ne_se_leve_pas_seule()
    {
        var user = new ApplicationUser { LockoutEnd = DateTimeOffset.MaxValue };
        Assert.Equal(AccountErrors.Suspended, user.LockoutError(Now));
        Assert.False(user.HasTemporaryLockout(Now));
    }

    [Fact]
    public void Un_verrou_temporaire_indique_l_attente_en_minutes_arrondie_au_dessus()
    {
        var user = new ApplicationUser { LockoutEnd = Now.AddMinutes(9.2) };
        var error = user.LockoutError(Now);
        Assert.Equal(ErrorType.TooManyRequests, error.Type);
        Assert.Contains("dans 10 min", error.Message);
        Assert.True(user.HasTemporaryLockout(Now));
    }

    [Fact]
    public void Un_compte_sans_verrou_n_a_rien_a_lever() =>
        Assert.False(new ApplicationUser().HasTemporaryLockout(Now));
}
