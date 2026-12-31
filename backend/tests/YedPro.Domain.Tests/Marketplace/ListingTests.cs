using YedPro.Domain.Marketplace;
using YedPro.Domain.Messaging;

namespace YedPro.Domain.Tests.Marketplace;

public class ListingTests
{
    private static readonly DateTime Now = new(2026, 12, 30, 10, 0, 0, DateTimeKind.Utc);
    private static readonly Guid Seller = Guid.NewGuid();
    private static readonly Guid Buyer = Guid.NewGuid();
    private const string Photo = "https://localhost:7100/uploads/2026/12/a.jpg";

    private static ListingContent Content(string title = "  Perceuse à percussion ", decimal price = 180, int photos = 1,
        ListingCategory category = ListingCategory.Tools, string url = Photo) =>
        new(title, price, category, ListingCondition.Good, 1, "  ", Enumerable.Repeat(url, photos).ToList());

    private static Listing Published(decimal price = 180) => Listing.Publish(Seller, Content(price: price), 0, Now).Value;

    [Fact]
    public void Une_annonce_publiee_est_disponible_et_nettoyee()
    {
        var listing = Published();

        Assert.Equal(("Perceuse à percussion", 180m, (decimal?)null, (string?)null), (listing.Title, listing.Price, listing.PreviousPrice, listing.Description));
        Assert.Equal((ListingStatus.Available, Now, Seller), (listing.Status, listing.CreatedAt, listing.SellerId));
        Assert.Equal(Photo, Assert.Single(listing.Photos));
    }

    [Fact]
    public void Une_annonce_incomplete_est_refusee()
    {
        Assert.Equal(ListingErrors.TitleTooShort, Listing.Publish(Seller, Content(title: " ab "), 0, Now).Error);
        Assert.Equal(ListingErrors.InvalidPrice, Listing.Publish(Seller, Content(price: -1), 0, Now).Error);
        Assert.Equal(ListingErrors.UnknownCategory, Listing.Publish(Seller, Content(category: (ListingCategory)99), 0, Now).Error);
        Assert.Equal(ListingErrors.PhotoRequired, Listing.Publish(Seller, Content(photos: 0), 0, Now).Error);
        Assert.Equal(ListingErrors.TooManyPhotos, Listing.Publish(Seller, Content(photos: 11), 0, Now).Error);
        Assert.Equal(ListingErrors.InvalidPhoto, Listing.Publish(Seller, Content(url: "https://ailleurs.tn/a.jpg"), 0, Now).Error);
        Assert.Equal(ListingErrors.DailyLimitReached, Listing.Publish(Seller, Content(), Listing.MaxPublishedPerDay, Now).Error);
    }

    [Fact]
    public void Un_article_peut_etre_gratuit() => Assert.Equal(0, Published(price: 0).Price);

    [Fact]
    public void Une_baisse_de_prix_garde_l_ancien_prix_et_une_hausse_l_efface()
    {
        var listing = Published();

        Assert.True(listing.EditBy(Seller, Content(price: 150)).IsSuccess);
        Assert.Equal((150m, (decimal?)180m), (listing.Price, listing.PreviousPrice));

        listing.EditBy(Seller, Content(title: "Perceuse Bosch", price: 150));
        Assert.Equal((decimal?)180m, listing.PreviousPrice);

        listing.EditBy(Seller, Content(price: 200));
        Assert.Null(listing.PreviousPrice);
    }

    [Fact]
    public void Seul_le_vendeur_modifie_son_annonce()
    {
        var listing = Published();

        Assert.Equal(ListingErrors.NotSeller, listing.EditBy(Buyer, Content()).Error);
        Assert.Equal(ListingErrors.NotSeller, listing.ChangeStatusBy(Buyer, ListingStatus.Sold).Error);
        Assert.Equal(ListingErrors.UnknownStatus, listing.ChangeStatusBy(Seller, (ListingStatus)9).Error);
    }

    [Fact]
    public void Les_photos_deja_sur_l_annonce_sont_gardees_a_la_modification()
    {
        const string shipped = "http://localhost:4200/demo/articles/1.jpg";
        var listing = Listing.ForDemo(Seller, Content(url: shipped), 250, Now);

        Assert.True(listing.EditBy(Seller, Content(url: shipped)).IsSuccess);
        Assert.Equal(ListingErrors.InvalidPhoto, listing.EditBy(Seller, Content(url: "http://localhost:4200/demo/autre.jpg")).Error);
    }

    [Fact]
    public void On_ecrit_au_vendeur_tant_que_l_article_n_est_pas_vendu()
    {
        var listing = Published();
        var conversation = Guid.NewGuid();

        Assert.Equal(ListingErrors.CannotContactSelf, listing.RecordInquiry(Seller, conversation, Now).Error);
        listing.ChangeStatusBy(Seller, ListingStatus.Reserved);
        Assert.True(listing.RecordInquiry(Buyer, conversation, Now).IsSuccess);
        var inquired = Assert.IsType<ListingInquired>(Assert.Single(listing.GetDomainEvents()));
        Assert.Equal((listing.Id, Seller, Buyer, conversation), (inquired.ListingId, inquired.SellerId, inquired.BuyerId, inquired.ConversationId));

        listing.ChangeStatusBy(Seller, ListingStatus.Sold);
        Assert.Equal(ListingErrors.AlreadySold, listing.RecordInquiry(Buyer, conversation, Now).Error);
    }

    [Fact]
    public void La_discussion_recoit_la_carte_de_l_annonce_puis_le_message()
    {
        var conversation = Conversation.Open(Buyer, Seller, Now).Value;
        var listingId = Guid.NewGuid();

        var (card, text) = conversation.InquireAbout(Buyer, listingId, "Toujours disponible ?", Now);

        Assert.Equal((Buyer, AttachmentTypes.Listing, listingId.ToString()), (card.SenderId, card.AttachmentType, card.AttachmentUrl));
        Assert.Equal((Buyer, "Toujours disponible ?"), (text.SenderId, text.Body));
        Assert.True(text.SentAt > card.SentAt);
        Assert.Equal(text.SentAt, conversation.LastMessageAt);
        Assert.Throws<DomainException>(() => conversation.InquireAbout(Guid.NewGuid(), listingId, "x", Now));
    }

    [Fact]
    public void Une_carte_d_annonce_ne_peut_pas_etre_envoyee_a_la_main()
    {
        var conversation = Conversation.Open(Buyer, Seller, Now).Value;
        var fake = MessageContent.Of("", Guid.NewGuid().ToString(), AttachmentTypes.Listing);

        Assert.Equal(ConversationErrors.AttachmentNotAllowed, conversation.PostMessage(Buyer, fake, false, false, Now).Error);
    }

    [Fact]
    public void Une_annonce_retiree_n_est_plus_modifiable_en_statut_ni_contactable()
    {
        var listing = Published();

        Assert.True(listing.WithdrawByAdmin("  Photo prise ailleurs ", Now).IsSuccess);

        Assert.Equal((true, "Photo prise ailleurs"), (listing.IsWithdrawn, listing.WithdrawalReason));
        Assert.Contains(new ListingWithdrawn(listing.Id, Seller, listing.Title, "Photo prise ailleurs", Now), listing.GetDomainEvents());
        Assert.Equal(ListingErrors.Withdrawn, listing.ChangeStatusBy(Seller, ListingStatus.Sold).Error);
        Assert.Equal(ListingErrors.Withdrawn, listing.CanBeInquiredBy(Buyer).Error);
        Assert.Equal(ListingErrors.AlreadyWithdrawn, listing.WithdrawByAdmin("Encore", Now).Error);
    }

    [Fact]
    public void Un_retrait_demande_un_motif() =>
        Assert.Equal(ListingErrors.WithdrawalReasonRequired, Published().WithdrawByAdmin(" ", Now).Error);

    [Fact]
    public void Une_annonce_remise_en_ligne_retrouve_son_etat()
    {
        var listing = Published();
        Assert.Equal(ListingErrors.NotWithdrawn, listing.RestoreByAdmin(Now).Error);
        listing.ChangeStatusBy(Seller, ListingStatus.Reserved);
        listing.WithdrawByAdmin("Doublon", Now);

        Assert.True(listing.RestoreByAdmin(Now).IsSuccess);

        Assert.Equal((false, (string?)null, ListingStatus.Reserved), (listing.IsWithdrawn, listing.WithdrawalReason, listing.Status));
        Assert.True(listing.CanBeInquiredBy(Buyer).IsSuccess);
    }
}
