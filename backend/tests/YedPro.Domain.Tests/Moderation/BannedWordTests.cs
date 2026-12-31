using YedPro.Domain.Common;
using YedPro.Domain.Moderation;

namespace YedPro.Domain.Tests.Moderation;

public class BannedWordTests
{
    private static readonly DateTime Now = new(2026, 12, 31, 10, 0, 0, DateTimeKind.Utc);

    private static bool Found(string word, string text) =>
        PlainWords.Contains(PlainWords.Of(text), BannedWord.Create(word, BannedWordKind.Insult, Now).Value.Plain);

    [Theory]
    [InlineData("voleur", "C'est un VOLEUR !")]
    [InlineData("voleur", "Tous des voleurs.")]
    [InlineData("escroc", "Éscroc, à éviter")]
    [InlineData("western union", "Payez par Western-Union")]
    [InlineData("سارق", "هذا سَارِق")]
    public void Un_mot_est_reconnu_quelle_que_soit_l_ecriture(string word, string text) => Assert.True(Found(word, text));

    [Theory]
    [InlineData("con", "Une construction en béton")]
    [InlineData("voleur", "")]
    public void Un_morceau_de_mot_ne_compte_pas(string word, string text) => Assert.False(Found(word, text));

    [Fact]
    public void Un_mot_trop_court_trop_long_ou_sans_type_est_refuse()
    {
        Assert.Equal(BannedWordErrors.TooShort, BannedWord.Create(" a! ", BannedWordKind.Scam, Now).Error);
        Assert.Equal(BannedWordErrors.TooLong, BannedWord.Create(new string('x', 61), BannedWordKind.Scam, Now).Error);
        Assert.Equal(BannedWordErrors.UnknownKind, BannedWord.Create("arnaque", (BannedWordKind)7, Now).Error);
    }

    [Fact]
    public void Un_signalement_automatique_n_a_pas_d_auteur()
    {
        var report = Report.FileAutomatically(ReportTargetType.Post, Guid.NewGuid(), "arnaque", Now);
        Assert.Equal((null, Report.AutomaticReason, "arnaque", ReportStatus.Open), (report.ReporterId, report.Reason, report.Details, report.Status));
    }
}
