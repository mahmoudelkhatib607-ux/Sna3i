namespace YedPro.Domain.Tests.Quotes;

public class QuoteLifecycleTests
{
    private static readonly DateTime Later = QuoteBuilder.Now.AddDays(1);

    [Fact]
    public void Le_client_accepte_un_devis_en_attente()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);

        Assert.True(quote.Accept(conversation.ClientId, Later).IsSuccess);
        Assert.Equal(QuoteStatus.Accepted, quote.Status);
        Assert.Equal(Later, quote.RespondedAt);
        var accepted = Assert.IsType<QuoteAccepted>(Assert.Single(quote.GetDomainEvents()));
        Assert.Equal(conversation.ArtisanId, accepted.ArtisanId);
    }

    [Fact]
    public void Le_client_refuse_un_devis_en_attente()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);

        Assert.True(quote.Reject(conversation.ClientId, Later).IsSuccess);
        Assert.Equal(QuoteStatus.Rejected, quote.Status);
        Assert.IsType<QuoteRejected>(Assert.Single(quote.GetDomainEvents()));
    }

    [Fact]
    public void Seul_le_client_de_la_conversation_repond()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);

        Assert.Equal(QuoteErrors.NotAllowed, quote.Accept(conversation.ArtisanId, Later).Error);
        Assert.Equal(QuoteErrors.NotAllowed, quote.Reject(Guid.NewGuid(), Later).Error);
        Assert.Equal(QuoteStatus.Pending, quote.Status);
        Assert.Empty(quote.GetDomainEvents());
    }

    [Fact]
    public void Un_devis_deja_traite_ne_change_plus()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Accepted(conversation);

        Assert.Equal(QuoteErrors.AlreadyAnswered, quote.Reject(conversation.ClientId, Later).Error);
        Assert.Equal(QuoteErrors.AlreadyAnswered, quote.Accept(conversation.ClientId, Later).Error);
        Assert.Equal(QuoteStatus.Accepted, quote.Status);
    }

    [Fact]
    public void Un_devis_expire_ne_peut_plus_etre_accepte_mais_peut_etre_refuse()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation, validDays: 1);
        var afterExpiry = QuoteBuilder.Now.AddDays(3);

        Assert.True(quote.IsExpired(afterExpiry));
        Assert.Equal(QuoteErrors.Expired, quote.Accept(conversation.ClientId, afterExpiry).Error);
        Assert.True(quote.Reject(conversation.ClientId, afterExpiry).IsSuccess);
        Assert.False(quote.IsExpired(afterExpiry)); // seul un devis en attente peut être « expiré »
    }

    [Fact]
    public void Un_devis_sans_limite_n_expire_jamais() =>
        Assert.False(QuoteBuilder.Pending(validDays: 0).IsExpired(QuoteBuilder.Now.AddYears(5)));

    [Fact]
    public void Les_travaux_commencent_puis_se_terminent()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Accepted(conversation);
        var end = Later.AddDays(5);

        Assert.True(quote.AdvanceTo(QuoteStatus.InProgress, conversation.ArtisanId, Later).IsSuccess);
        Assert.Equal(Later, quote.StartedAt);
        Assert.True(quote.AdvanceTo(QuoteStatus.Completed, conversation.ArtisanId, end).IsSuccess);

        Assert.Equal(QuoteStatus.Completed, quote.Status);
        Assert.Equal(Later, quote.StartedAt);
        Assert.Equal(end, quote.CompletedAt);
        Assert.Collection(quote.GetDomainEvents(),
            e => Assert.IsType<QuoteWorkStarted>(e),
            e => Assert.IsType<QuoteCompleted>(e));
    }

    [Fact]
    public void Terminer_directement_un_devis_accepte_fixe_aussi_le_debut()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Accepted(conversation);

        Assert.True(quote.AdvanceTo(QuoteStatus.Completed, conversation.ArtisanId, Later).IsSuccess);
        Assert.Equal(Later, quote.StartedAt);
        Assert.Equal(Later, quote.CompletedAt);
    }

    [Theory]
    [InlineData(QuoteStatus.Pending)]
    [InlineData(QuoteStatus.Accepted)]
    [InlineData(QuoteStatus.Rejected)]
    [InlineData((QuoteStatus)99)]
    public void Les_autres_transitions_sont_refusees(QuoteStatus target)
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Accepted(conversation);

        Assert.Equal(QuoteErrors.InvalidTransition, quote.AdvanceTo(target, conversation.ArtisanId, Later).Error);
        Assert.Equal(QuoteStatus.Accepted, quote.Status);
    }

    [Fact]
    public void Un_devis_en_attente_ne_peut_pas_avancer()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Pending(conversation);
        Assert.Equal(QuoteErrors.InvalidTransition, quote.AdvanceTo(QuoteStatus.InProgress, conversation.ArtisanId, Later).Error);
    }

    [Fact]
    public void Seul_l_artisan_emetteur_fait_avancer_les_travaux()
    {
        var conversation = QuoteBuilder.Conversation();
        var quote = QuoteBuilder.Accepted(conversation);
        Assert.Equal(QuoteErrors.NotAllowed, quote.AdvanceTo(QuoteStatus.InProgress, conversation.ClientId, Later).Error);
    }
}
