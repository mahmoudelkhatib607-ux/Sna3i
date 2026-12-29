namespace YedPro.Domain.Tests.Common;

public class ResultTests
{
    [Fact]
    public void Un_succes_porte_sa_valeur()
    {
        Result<int> result = 42;
        Assert.True(result.IsSuccess);
        Assert.Equal(42, result.Value);
        Assert.Throws<InvalidOperationException>(() => result.Error);
    }

    [Fact]
    public void Un_echec_porte_son_erreur()
    {
        Result<int> result = Error.NotFound();
        Assert.True(result.IsFailure);
        Assert.Equal(ErrorType.NotFound, result.Error.Type);
        Assert.Throws<InvalidOperationException>(() => result.Value);
    }

    [Fact]
    public void Deux_entites_du_meme_type_et_meme_id_sont_egales()
    {
        var a = QuoteBuilderForEquality.Line();
        Assert.Equal(a, a);
        Assert.NotEqual(a, QuoteBuilderForEquality.Line());
    }

    private static class QuoteBuilderForEquality
    {
        public static QuoteLine Line() => Assert.Single(Tests.Quotes.QuoteBuilder.Create().Value.Lines);
    }
}
