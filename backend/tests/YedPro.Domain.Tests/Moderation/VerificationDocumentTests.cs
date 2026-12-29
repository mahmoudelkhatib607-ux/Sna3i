using YedPro.Domain.Artisans;
using YedPro.Domain.Moderation;

namespace YedPro.Domain.Tests.Moderation;

public class VerificationDocumentTests
{
    private static readonly DateTime Now = new(2026, 12, 29, 10, 0, 0, DateTimeKind.Utc);
    private static readonly byte[] PdfHeader = "%PDF-1.7 abc"u8.ToArray();
    private static readonly DocumentType AnyType = Enum.GetValues<DocumentType>()[0];

    private static VerificationDocument Submit(string name = "cin.pdf") =>
        VerificationDocument.Submit(Guid.NewGuid(), AnyType, "abc.pdf", name, DocumentFormat.Pdf, 100, Now);

    [Fact]
    public void Le_format_est_reconnu_aux_premiers_octets()
    {
        Assert.Equal(DocumentFormat.Pdf, DocumentFormat.Detect(PdfHeader));
        Assert.Equal(DocumentFormat.Jpeg, DocumentFormat.Detect([0xFF, 0xD8, 0xFF, 0xE0]));
        Assert.Equal(DocumentFormat.Png, DocumentFormat.Detect([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
        Assert.Equal(DocumentFormat.Webp, DocumentFormat.Detect("RIFF0000WEBP"u8));
        Assert.Null(DocumentFormat.Detect("RIFF0000WAVE"u8));
        Assert.Null(DocumentFormat.Detect("<html>"u8));
        Assert.Null(DocumentFormat.Detect([]));
    }

    [Fact]
    public void Le_fichier_est_controle_dans_l_ordre_taille_type_format()
    {
        Assert.Equal(VerificationErrors.FileTooLarge,
            VerificationDocument.CheckFile((DocumentType)999, VerificationDocument.MaxBytes + 1, []).Error);
        Assert.Equal(VerificationErrors.UnknownType, VerificationDocument.CheckFile((DocumentType)999, 10, []).Error);
        Assert.Equal(VerificationErrors.UnsupportedFormat, VerificationDocument.CheckFile(AnyType, 10, [1, 2, 3]).Error);
        Assert.Equal(DocumentFormat.Pdf, VerificationDocument.CheckFile(AnyType, VerificationDocument.MaxBytes, PdfHeader).Value);
    }

    [Theory]
    [InlineData(7, 0, true)]
    [InlineData(8, 0, false)]
    [InlineData(8, 1, true)]
    public void Les_pieces_remplacees_ne_comptent_pas_dans_la_limite(int current, int replaced, bool allowed) =>
        Assert.Equal(allowed, VerificationDocument.CheckQuota(current, replaced).IsSuccess);

    [Fact]
    public void Une_piece_deposee_est_en_attente_et_son_nom_est_limite()
    {
        var document = Submit(new string('a', 250));
        Assert.NotEqual(Guid.Empty, document.Id);
        Assert.Equal(DocumentStatus.Pending, document.Status);
        Assert.Equal(200, document.OriginalName.Length);
        Assert.Equal(Now, document.UploadedAt);
    }

    [Fact]
    public void Une_piece_validee_ne_peut_plus_etre_retiree_ni_refusee()
    {
        var document = Submit();
        Assert.True(document.CheckRemoval().IsSuccess);
        document.Approve(Now);
        document.Reject(VerificationRejectionNote.From("flou"), Now);
        Assert.Equal(DocumentStatus.Approved, document.Status);
        Assert.Null(document.ReviewNote);
        Assert.Equal(VerificationErrors.ApprovedCannotBeRemoved, document.CheckRemoval().Error);
    }

    [Fact]
    public void Une_piece_refusee_porte_le_motif()
    {
        var document = Submit();
        document.Reject(VerificationRejectionNote.From(" Photo floue "), Now);
        Assert.Equal(DocumentStatus.Rejected, document.Status);
        Assert.Equal("Photo floue", document.ReviewNote);
        Assert.Equal(Now, document.ReviewedAt);
    }

    [Fact]
    public void Seuls_le_proprietaire_et_un_administrateur_lisent_la_piece()
    {
        var document = Submit();
        Assert.True(document.CanBeReadBy(document.UserId, isAdmin: false));
        Assert.True(document.CanBeReadBy(Guid.NewGuid(), isAdmin: true));
        Assert.False(document.CanBeReadBy(Guid.NewGuid(), isAdmin: false));
    }

    [Fact]
    public void Les_decisions_sur_un_artisan_levent_leurs_evenements()
    {
        var profile = ArtisanProfile.OpenFor(Guid.NewGuid(), [3, 3, 5]);
        Assert.Equal([3, 5], profile.ArtisanTrades.Select(t => t.TradeId));

        profile.RejectVerification(VerificationRejectionNote.From(null), Now);
        Assert.False(profile.IsVerified);
        Assert.IsType<ArtisanVerificationRejected>(Assert.Single(profile.GetDomainEvents()));

        profile.ClearDomainEvents();
        profile.Verify(Now);
        Assert.True(profile.IsVerified);
        Assert.Equal(new ArtisanVerified(profile.UserId, Now), Assert.Single(profile.GetDomainEvents()));
    }
}
