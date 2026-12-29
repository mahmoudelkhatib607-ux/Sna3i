namespace YedPro.Domain.Tests.Quotes;

public class QuoteRevisionTests
{
    private static readonly DateTime Later = QuoteBuilder.Now.AddDays(2);

    private static Result Revise(Quote quote, Guid? by = null, decimal price = 250m, IReadOnlyList<QuoteLineDraft>? lines = null) =>
        quote.Revise(by ?? quote.ArtisanId, " Portail peint ", lines ?? [QuoteBuilder.Line(unitPrice: price)],
            VatRate.Create(7m).Value, 15, 20, null, Later);

    [Fact]
    public void L_artisan_modifie_et_l_ancienne_version_est_gardee()
    {
        var quote = QuoteBuilder.Pending();
        var before = (quote.Reference, quote.Total, quote.ValidUntil);

        Assert.True(Revise(quote).IsSuccess);

        Assert.Equal(2, quote.Version);
        Assert.Equal(before.Reference, quote.Reference);
        Assert.Equal("Portail peint", quote.Title);
        Assert.Equal(267.5m, quote.Total);
        Assert.Equal(Later.Date.AddDays(16).AddSeconds(-1), quote.ValidUntil);
        Assert.Equal(Later, quote.IssuedAt);
        Assert.IsType<QuoteRevised>(Assert.Single(quote.GetDomainEvents()));

        var old = Assert.Single(quote.Revisions);
        Assert.Equal((1, "Portail fer forgé", before.Total, before.ValidUntil, QuoteBuilder.Now),
            (old.Version, old.Title, old.Total, old.ValidUntil, old.IssuedAt));
        Assert.Equal(100m, Assert.Single(old.Lines).UnitPrice);
    }

    [Fact]
    public void Une_modification_invalide_ne_change_rien()
    {
        var quote = QuoteBuilder.Pending();
        var total = quote.Total;

        Assert.Equal(QuoteErrors.LineWithoutLabel, Revise(quote, lines: [QuoteBuilder.Line(), QuoteBuilder.Line(label: " ")]).Error);
        Assert.Equal(QuoteErrors.TotalMustBePositive, Revise(quote, lines: [QuoteBuilder.Line(unitPrice: 0)]).Error);

        Assert.Equal((1, total, 1, 0), (quote.Version, quote.Total, quote.Lines.Count, quote.Revisions.Count));
        Assert.Empty(quote.GetDomainEvents());
    }

    [Fact]
    public void Le_client_doit_repondre_a_la_version_actuelle()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);
        Revise(quote);

        Assert.Equal(QuoteErrors.Changed, quote.Accept(conversation.ClientId, Later).Error);
        Assert.Equal(QuoteErrors.Changed, quote.Reject(conversation.ClientId, Later, 1).Error);
        Assert.Equal(QuoteStatus.Pending, quote.Status);
        Assert.True(quote.Accept(conversation.ClientId, Later, 2).IsSuccess);
    }

    [Fact]
    public void Un_devis_expire_redevient_valable_apres_modification()
    {
        var quote = QuoteBuilder.Pending(validDays: 1);
        Assert.True(quote.IsExpired(Later.AddDays(1)));
        Assert.True(Revise(quote).IsSuccess);
        Assert.False(quote.IsExpired(Later.AddDays(1)));
    }

    [Fact]
    public void Un_devis_accepte_ne_se_modifie_ni_ne_s_annule()
    {
        var quote = QuoteBuilder.Accepted(QuoteBuilder.Conversation());

        Assert.Equal(QuoteErrors.NoLongerEditable, Revise(quote).Error);
        Assert.Equal(QuoteErrors.NoLongerEditable, quote.Cancel(quote.ArtisanId, Later).Error);
        Assert.Equal(1, quote.Version);
    }

    [Fact]
    public void Un_devis_annule_ne_s_accepte_plus()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);

        Assert.True(quote.Cancel(conversation.ArtisanId, Later).IsSuccess);
        Assert.IsType<QuoteCancelled>(Assert.Single(quote.GetDomainEvents()));
        Assert.Equal(QuoteErrors.Cancelled, quote.Accept(conversation.ClientId, Later).Error);
        Assert.Equal(QuoteErrors.NoLongerEditable, Revise(quote).Error);
    }

    [Fact]
    public void Seul_l_artisan_du_devis_modifie_ou_annule()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);

        Assert.Equal(QuoteErrors.NotAllowed, Revise(quote, by: conversation.ClientId).Error);
        Assert.Equal(QuoteErrors.NotAllowed, quote.Cancel(Guid.NewGuid(), Later).Error);
        Assert.Equal((1, QuoteStatus.Pending), (quote.Version, quote.Status));
    }
}
