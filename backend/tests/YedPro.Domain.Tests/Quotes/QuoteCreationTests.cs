namespace YedPro.Domain.Tests.Quotes;

public class QuoteCreationTests
{
    [Fact]
    public void Calcule_sous_total_tva_total_et_acompte()
    {
        var quote = QuoteBuilder.Create(
            lines: [QuoteBuilder.Line(quantity: 2, unitPrice: 150m), QuoteBuilder.Line("Pose", unitPrice: 80m)],
            vat: 19m, depositPercent: 30).Value;

        Assert.Equal(380m, quote.SubTotal);
        Assert.Equal(72.20m, quote.VatAmount);
        Assert.Equal(452.20m, quote.Total);
        Assert.Equal(135.66m, quote.DepositAmount);
        Assert.Equal(QuoteStatus.Pending, quote.Status);
        Assert.Equal("D2026-0007", quote.Reference);
    }

    [Fact]
    public void Sans_tva_le_total_vaut_le_hors_taxe()
    {
        var quote = QuoteBuilder.Create(vat: 0m).Value;
        Assert.Equal(100m, quote.Total);
        Assert.Equal(0m, quote.VatAmount);
    }

    [Fact]
    public void Une_ligne_sans_prix_unitaire_le_deduit_du_montant()
    {
        var quote = QuoteBuilder.Create(lines: [QuoteBuilder.Line(quantity: 3, unitPrice: 0, amount: 100m)]).Value;
        var line = Assert.Single(quote.Lines);
        Assert.Equal(33.33m, line.UnitPrice);
        Assert.Equal(100m, line.Amount);
    }

    [Fact]
    public void Une_quantite_nulle_ou_negative_vaut_un()
    {
        var quote = QuoteBuilder.Create(lines: [QuoteBuilder.Line(quantity: 0, unitPrice: 40m)]).Value;
        Assert.Equal(1m, Assert.Single(quote.Lines).Quantity);
    }

    [Fact]
    public void Les_textes_sont_nettoyes_et_les_lignes_gardent_leur_ordre()
    {
        var quote = QuoteBuilder.Create(
            lines: [QuoteBuilder.Line("  Dépose  ", unit: "  "), QuoteBuilder.Line("Pose", unit: " m² ")],
            notes: "   ", title: "  Cuisine  ").Value;

        Assert.Equal("Cuisine", quote.Title);
        Assert.Null(quote.Notes);
        Assert.Collection(quote.Lines.OrderBy(l => l.SortOrder),
            l => { Assert.Equal("Dépose", l.Label); Assert.Null(l.Unit); Assert.Equal(0, l.SortOrder); },
            l => { Assert.Equal("Pose", l.Label); Assert.Equal("m²", l.Unit); Assert.Equal(1, l.SortOrder); });
    }

    [Fact]
    public void La_validite_court_jusqu_a_la_fin_du_dernier_jour()
    {
        var quote = QuoteBuilder.Create(validDays: 30).Value;
        Assert.Equal(new DateTime(2027, 1, 27, 23, 59, 59, DateTimeKind.Utc), quote.ValidUntil);
        Assert.Null(QuoteBuilder.Create(validDays: 0).Value.ValidUntil);
    }

    [Fact]
    public void Une_ligne_sans_libelle_est_refusee() =>
        Assert.Equal(QuoteErrors.LineWithoutLabel, QuoteBuilder.Create(lines: [QuoteBuilder.Line(label: " ")]).Error);

    [Theory]
    [InlineData(-5)]
    [InlineData(10_000_000.01)]
    public void Un_montant_de_ligne_hors_limites_est_refuse(decimal unitPrice) =>
        Assert.Equal(QuoteErrors.InvalidLineAmount,
            QuoteBuilder.Create(lines: [QuoteBuilder.Line(unitPrice: 0, amount: unitPrice)]).Error);

    [Fact]
    public void Les_lignes_sont_verifiees_dans_l_ordre_de_saisie() =>
        Assert.Equal(QuoteErrors.InvalidLineAmount, QuoteBuilder.Create(lines:
            [QuoteBuilder.Line(unitPrice: 0, amount: -1m), QuoteBuilder.Line(label: "")]).Error);

    [Fact]
    public void Un_total_nul_est_refuse() =>
        Assert.Equal(QuoteErrors.TotalMustBePositive,
            QuoteBuilder.Create(lines: [QuoteBuilder.Line(unitPrice: 0, amount: 0)]).Error);

    [Fact]
    public void Seul_l_artisan_de_la_conversation_peut_emettre()
    {
        var conversation = QuoteBuilder.Conversation();
        Assert.Throws<DomainException>(() => Quote.Create(conversation, Guid.NewGuid(), "Devis",
            [QuoteBuilder.Line()], VatRate.Create(0).Value, 30, 0, null, null, QuoteReference.Next(2026, 0), QuoteBuilder.Now));
    }

    [Fact]
    public void La_creation_publie_QuoteCreated_avec_le_client_de_la_conversation()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Create(conversation).Value;

        var created = Assert.IsType<QuoteCreated>(Assert.Single(quote.GetDomainEvents()));
        Assert.Equal(quote.Id, created.QuoteId);
        Assert.Equal(conversation.Id, created.ConversationId);
        Assert.Equal(conversation.ArtisanId, created.ArtisanId);
        Assert.Equal(conversation.ClientId, created.ClientId);
    }

    [Fact]
    public void Un_devis_refuse_a_la_creation_ne_publie_rien() =>
        Assert.True(QuoteBuilder.Create(lines: [QuoteBuilder.Line(label: null)]).IsFailure);
}
