namespace YedPro.Domain.Marketplace;

/// <summary>Contenu d'une annonce tel que saisi par le vendeur (publication ou modification).</summary>
public sealed record ListingContent(string Title, decimal Price, int CategoryId, ListingCondition Condition,
    int CityId, string? Description, IReadOnlyList<string> Photos);

/// <summary>
/// Annonce de la marketplace : outil, matériau, porte, meuble… vendu par un utilisateur (artisan ou client).
/// Racine de son agrégat. Cycle : disponible ↔ réservée → vendue (le vendeur peut la remettre en vente).
/// </summary>
public sealed class Listing : AggregateRoot<Guid>
{
    /// <summary>Annonces qu'un vendeur peut publier en 24 h.</summary>
    public const int MaxPublishedPerDay = 20;
    public const int MaxPhotos = 10;
    public const int TitleMinLength = 3;
    public const int TitleMaxLength = 100;
    public const int DescriptionMaxLength = 3000;
    public const decimal MaxPrice = 10_000_000;
    public const int WithdrawalReasonMaxLength = 300;

    private Listing() { } // EF Core

    public Guid SellerId { get; private set; }
    public ApplicationUser Seller { get; private set; } = null!;
    public string Title { get; private set; } = string.Empty;
    /// <summary>Prix en dinars ; 0 = gratuit.</summary>
    public decimal Price { get; private set; }
    /// <summary>Ancien prix, affiché barré après une baisse.</summary>
    public decimal? PreviousPrice { get; private set; }
    /// <summary>Rayon (<see cref="ListingCategory"/>).</summary>
    public int CategoryId { get; private set; }
    public ListingCondition Condition { get; private set; }
    public int CityId { get; private set; }
    public City City { get; private set; } = null!;
    public string? Description { get; private set; }
    /// <summary>Photos dans l'ordre choisi ; la première sert de couverture.</summary>
    public List<string> Photos { get; private set; } = [];
    public ListingStatus Status { get; private set; }
    public DateTime CreatedAt { get; private set; }
    /// <summary>Retirée par un administrateur : seul le vendeur la voit encore (dans « Mes annonces »), avec le motif.</summary>
    public DateTime? WithdrawnAt { get; private set; }
    public string? WithdrawalReason { get; private set; }

    public bool IsWithdrawn => WithdrawnAt is not null;

    /// <summary>
    /// Met un article en vente (ville et rayon déjà vérifiés) : une à <see cref="MaxPhotos"/> photos téléversées sur YedPro,
    /// au plus <see cref="MaxPublishedPerDay"/> annonces en 24 h (<paramref name="publishedLast24h"/> : déjà publiées).
    /// </summary>
    public static Result<Listing> Publish(Guid sellerId, ListingContent content, int publishedLast24h, DateTime nowUtc)
    {
        var valid = Check(content, known: []);
        if (valid.IsFailure) return valid.Error;
        if (publishedLast24h >= MaxPublishedPerDay) return ListingErrors.DailyLimitReached;
        var listing = New(sellerId, content, nowUtc);
        listing.Raise(new ListingWritten(listing.Id, listing.Title, listing.Description, nowUtc));
        return listing;
    }

    /// <summary>Jeu de démo (<c>DemoMarketplace</c>) : ses photos sont livrées avec le site, pas téléversées.</summary>
    public static Listing ForDemo(Guid sellerId, ListingContent content, decimal? previousPrice, DateTime createdAt)
    {
        var listing = New(sellerId, content, createdAt);
        listing.PreviousPrice = previousPrice;
        return listing;
    }

    private static Listing New(Guid sellerId, ListingContent content, DateTime createdAt)
    {
        var listing = new Listing { Id = Guid.NewGuid(), SellerId = sellerId, CreatedAt = createdAt, Price = content.Price };
        listing.Fill(content);
        return listing;
    }

    public bool IsSoldBy(Guid userId) => SellerId == userId;

    /// <summary>Le vendeur modifie son annonce. Une baisse de prix garde l'ancien (affiché barré), une hausse l'efface.</summary>
    public Result EditBy(Guid sellerId, ListingContent content, DateTime nowUtc)
    {
        if (!IsSoldBy(sellerId)) return ListingErrors.NotSeller;
        var valid = Check(content, known: Photos);
        if (valid.IsFailure) return valid;

        if (content.Price < Price) PreviousPrice = Price;
        else if (content.Price > Price) PreviousPrice = null;
        Price = content.Price;
        Fill(content);
        Raise(new ListingWritten(Id, Title, Description, nowUtc));
        return Result.Success();
    }

    /// <summary>Le vendeur indique que l'article est réservé, vendu, ou de nouveau disponible.</summary>
    public Result ChangeStatusBy(Guid sellerId, ListingStatus status)
    {
        if (!IsSoldBy(sellerId)) return ListingErrors.NotSeller;
        if (!Enum.IsDefined(status)) return ListingErrors.UnknownStatus;
        if (IsWithdrawn) return ListingErrors.Withdrawn;
        Status = status;
        return Result.Success();
    }

    /// <summary>
    /// Un administrateur retire l'annonce de la marketplace, avec un motif envoyé au vendeur. Le vendeur peut la corriger,
    /// mais seul un administrateur la remet en ligne.
    /// </summary>
    public Result WithdrawByAdmin(string? reason, DateTime nowUtc)
    {
        if (IsWithdrawn) return ListingErrors.AlreadyWithdrawn;
        var text = reason?.Trim() ?? "";
        if (text.Length == 0) return ListingErrors.WithdrawalReasonRequired;
        WithdrawnAt = nowUtc;
        WithdrawalReason = text.Length > WithdrawalReasonMaxLength ? text[..WithdrawalReasonMaxLength] : text;
        Raise(new ListingWithdrawn(Id, SellerId, Title, WithdrawalReason, nowUtc));
        return Result.Success();
    }

    /// <summary>Un administrateur remet l'annonce en ligne, dans l'état où elle était.</summary>
    public Result RestoreByAdmin(DateTime nowUtc)
    {
        if (!IsWithdrawn) return ListingErrors.NotWithdrawn;
        WithdrawnAt = null;
        WithdrawalReason = null;
        Raise(new ListingRestored(Id, SellerId, Title, nowUtc));
        return Result.Success();
    }

    /// <summary>On écrit au vendeur tant que l'article n'est pas vendu, sauf à soi-même.</summary>
    public Result CanBeInquiredBy(Guid buyerId)
    {
        if (IsSoldBy(buyerId)) return ListingErrors.CannotContactSelf;
        if (IsWithdrawn) return ListingErrors.Withdrawn;
        return Status == ListingStatus.Sold ? ListingErrors.AlreadySold : Result.Success();
    }

    /// <summary>L'acheteur a écrit au vendeur (carte et message déposés dans leur conversation).</summary>
    public Result RecordInquiry(Guid buyerId, Guid conversationId, DateTime nowUtc)
    {
        var allowed = CanBeInquiredBy(buyerId);
        if (allowed.IsFailure) return allowed;
        Raise(new ListingInquired(Id, SellerId, buyerId, conversationId, Title, nowUtc));
        return Result.Success();
    }

    private void Fill(ListingContent content)
    {
        Title = content.Title.Trim();
        CategoryId = content.CategoryId;
        Condition = content.Condition;
        CityId = content.CityId;
        Description = string.IsNullOrWhiteSpace(content.Description) ? null : content.Description.Trim();
        Photos = [.. content.Photos];
    }

    /// <param name="content">Contenu saisi.</param>
    /// <param name="known">Photos déjà sur l'annonce, acceptées telles quelles.</param>
    private static Result Check(ListingContent content, IReadOnlyCollection<string> known)
    {
        if (content.Title.Trim().Length < TitleMinLength) return ListingErrors.TitleTooShort;
        if (content.Price is < 0 or > MaxPrice) return ListingErrors.InvalidPrice;
        if (!Enum.IsDefined(content.Condition)) return ListingErrors.UnknownCondition;
        if (content.Photos.Count == 0) return ListingErrors.PhotoRequired;
        if (content.Photos.Count > MaxPhotos) return ListingErrors.TooManyPhotos;
        if (!content.Photos.All(p => known.Contains(p) || PortfolioItem.IsUploadUrl(p))) return ListingErrors.InvalidPhoto;
        return Result.Success();
    }
}
