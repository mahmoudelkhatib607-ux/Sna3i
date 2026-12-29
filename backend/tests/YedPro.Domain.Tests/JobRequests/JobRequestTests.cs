using YedPro.Domain.JobRequests;

namespace YedPro.Domain.Tests.JobRequests;

public class JobRequestTests
{
    private static readonly DateTime Now = new(2026, 12, 28, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid ClientId = Guid.NewGuid();
    private static readonly Guid ArtisanId = Guid.NewGuid();
    private const string Photo1 = "https://localhost:7100/uploads/2026/12/a.png";
    private const string Photo2 = "http://localhost:7100/uploads/2026/12/b.png";

    private static Result<JobRequest> Publish(IReadOnlyList<string>? photos = null, int publishedLast24h = 0,
        DateTime? preferredDate = null) =>
        JobRequest.Publish(ClientId, 5, 1, "  Remplacement chauffe-eau ", " Chauffe-eau de 80 L en panne. ", 850m, true,
            preferredDate, photos ?? [Photo1, Photo2], publishedLast24h, Now);

    private static JobRequest Open()
    {
        var job = Publish().Value;
        job.ClearDomainEvents();
        return job;
    }

    [Fact]
    public void Le_client_publie_une_demande_ouverte()
    {
        var job = Publish(preferredDate: new DateTime(2027, 3, 15, 14, 30, 0)).Value;

        Assert.Equal(JobRequestStatus.Open, job.Status);
        Assert.Equal("Remplacement chauffe-eau", job.Title);
        Assert.Equal("Chauffe-eau de 80 L en panne.", job.Description);
        Assert.Equal(new DateTime(2027, 3, 15), job.PreferredDate);
        Assert.Equal(Now, job.CreatedAt);
        Assert.Equal(new[] { Photo1, Photo2 }, job.Photos.OrderBy(p => p.SortOrder).Select(p => p.Url));
        Assert.All(job.Photos, p => Assert.Equal(job.Id, p.JobRequestId));
        var published = Assert.IsType<JobRequestPublished>(Assert.Single(job.GetDomainEvents()));
        Assert.Equal((job.Id, 5, (int?)1, true), (published.JobRequestId, published.TradeId, published.CityId, published.IsUrgent));
    }

    [Theory]
    [InlineData("https://exemple.test/x.jpg")]       // hors de /uploads/
    [InlineData("ftp://localhost/uploads/x.jpg")]    // ni http ni https
    [InlineData("/uploads/2026/12/x.png")]           // URL relative
    public void Seules_les_photos_televersees_sur_YedPro_sont_acceptees(string url) =>
        Assert.Equal(JobRequestErrors.InvalidPhoto, Publish([Photo1, url]).Error);

    [Fact]
    public void Pas_plus_de_dix_demandes_en_vingt_quatre_heures()
    {
        Assert.True(Publish(publishedLast24h: 9).IsSuccess);
        Assert.Equal(JobRequestErrors.DailyLimitReached, Publish(publishedLast24h: 10).Error);
        // Une photo invalide est signalée avant la limite quotidienne.
        Assert.Equal(JobRequestErrors.InvalidPhoto, Publish(["https://exemple.test/x.jpg"], publishedLast24h: 10).Error);
    }

    [Fact]
    public void Un_artisan_repond_une_fois_a_une_demande_ouverte()
    {
        var job = Open();
        var conversationId = Guid.NewGuid();

        var response = job.RecordResponse(ArtisanId, conversationId, Now).Value;

        Assert.Same(response, job.ResponseOf(ArtisanId));
        Assert.Equal((job.Id, conversationId, Now), (response.JobRequestId, response.ConversationId, response.CreatedAt));
        var answered = Assert.IsType<JobRequestAnswered>(Assert.Single(job.GetDomainEvents()));
        Assert.Equal((ClientId, ArtisanId, conversationId), (answered.ClientId, answered.ArtisanId, answered.ConversationId));
        Assert.Throws<DomainException>(() => job.RecordResponse(ArtisanId, conversationId, Now));
    }

    [Fact]
    public void On_ne_repond_ni_a_sa_propre_demande_ni_a_une_demande_fermee()
    {
        var job = Open();
        Assert.Equal(JobRequestErrors.CannotAnswerOwnRequest, job.CanBeAnsweredBy(ClientId).Error);
        Assert.Equal(JobRequestErrors.CannotAnswerOwnRequest, job.RecordResponse(ClientId, Guid.NewGuid(), Now).Error);

        Assert.True(job.CloseBy(ClientId, Now).IsSuccess);
        Assert.Equal(JobRequestErrors.NotOpen, job.CanBeAnsweredBy(ArtisanId).Error);
        Assert.Null(job.ResponseOf(ArtisanId));
        Assert.Empty(job.GetDomainEvents());
    }

    [Fact]
    public void Seul_l_auteur_cloture_ou_rouvre_sa_demande()
    {
        var job = Open();

        Assert.Equal(JobRequestErrors.NotAuthor, job.CloseBy(ArtisanId, Now).Error);
        Assert.Equal(JobRequestErrors.NotAuthor, job.ReopenBy(ArtisanId).Error);
        Assert.Equal(JobRequestStatus.Open, job.Status);
    }

    [Fact]
    public void La_cloture_est_sans_effet_sur_une_demande_deja_close()
    {
        var job = Open();

        Assert.True(job.CloseBy(ClientId, Now).IsSuccess);
        Assert.True(job.CloseBy(ClientId, Now.AddDays(1)).IsSuccess);
        Assert.Equal(JobRequestStatus.Closed, job.Status);
        Assert.Equal(Now, job.ClosedAt);
    }

    [Fact]
    public void Une_demande_close_sans_artisan_retenu_peut_etre_rouverte()
    {
        var job = Open();
        Assert.True(job.CloseBy(ClientId, Now).IsSuccess);

        Assert.True(job.ReopenBy(ClientId).IsSuccess);
        Assert.Equal(JobRequestStatus.Open, job.Status);
        Assert.Null(job.ClosedAt);
    }

    [Fact]
    public void Une_demande_attribuee_puis_close_reste_close()
    {
        var job = Open();
        job.AssignTo(ArtisanId);
        Assert.Equal(JobRequestStatus.Assigned, job.Status);
        Assert.Equal(ArtisanId, job.AssignedArtisanId);
        job.Close(Now);

        Assert.True(job.ReopenBy(ClientId).IsSuccess);
        Assert.Equal(JobRequestStatus.Closed, job.Status);
        Assert.Equal(Now, job.ClosedAt);
    }

    [Fact]
    public void Seule_une_demande_ouverte_peut_etre_attribuee()
    {
        var job = Open();
        job.Close(Now);
        job.AssignTo(ArtisanId);

        Assert.Equal(JobRequestStatus.Closed, job.Status);
        Assert.Null(job.AssignedArtisanId);
    }
}
