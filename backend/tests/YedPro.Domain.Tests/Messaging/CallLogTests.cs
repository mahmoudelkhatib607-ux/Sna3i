namespace YedPro.Domain.Tests.Messaging;

public class CallLogTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData(0, "0:00")]
    [InlineData(5, "0:05")]
    [InlineData(155, "2:35")]
    [InlineData(3599, "59:59")]
    [InlineData(3600, "1:00:00")]
    [InlineData(3725, "1:02:05")]
    public void La_duree_s_affiche_en_minutes_puis_en_heures(int seconds, string expected)
    {
        Assert.Equal(expected, CallLog.FormatDuration(seconds));
    }

    [Theory]
    [InlineData("video", "video")]
    [InlineData("audio", "audio")]
    [InlineData("VIDEO", "audio")]
    [InlineData(null, "audio")]
    public void Tout_ce_qui_n_est_pas_video_est_un_appel_vocal(string? kind, string expected)
    {
        Assert.Equal(expected, CallLog.NormalizeKind(kind));
        Assert.Equal(expected, CallLog.Missed(kind).Kind);
    }

    [Fact]
    public void Un_appel_manque_n_a_pas_de_duree()
    {
        var call = CallLog.Missed("audio");

        Assert.True(call.IsMissed);
        Assert.Null(call.Seconds);
        Assert.Equal("Appel vocal manqué", call.Body);
        Assert.Equal("audio|missed", call.AttachmentUrl);
        Assert.Equal(call, CallLog.Of("audio", null));
    }

    [Fact]
    public void La_duree_d_un_appel_decroche_est_en_secondes_entieres_jamais_negative()
    {
        Assert.Equal(62, CallLog.Answered("video", Now, Now.AddSeconds(62.9)).Seconds);
        Assert.Equal(0, CallLog.Answered("video", Now, Now.AddSeconds(-3)).Seconds);
        Assert.Equal("Appel vidéo · 1:02", CallLog.Answered("video", Now, Now.AddSeconds(62)).Body);
        Assert.Equal("video|62", CallLog.Of("video", 62).AttachmentUrl);
    }
}
