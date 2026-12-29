using YedPro.Domain.Moderation;

namespace YedPro.Domain.Tests.Moderation;

public class VerificationRejectionNoteTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Sans_motif_le_motif_par_defaut_est_utilise(string? note)
    {
        Assert.Equal("Pièces illisibles ou incomplètes.", VerificationRejectionNote.From(note).Value);
    }

    [Fact]
    public void Le_motif_saisi_est_nettoye()
    {
        Assert.Equal("Photo de la CIN floue.", VerificationRejectionNote.From("  Photo de la CIN floue. ").Value);
    }
}
