namespace YedPro.Domain.Social;

/// <summary>
/// Publication (réalisation) d'un artisan, ou partage d'une autre publication (CDC §4.3 / 4.4) : racine de l'agrégat.
/// Ses photos en font partie ; réactions et commentaires sont des entités rattachées, jamais chargées en entier
/// (des milliers de lignes) : les méthodes métier reçoivent celle qui est concernée et tiennent les compteurs à jour.
/// Les setters encore publics sont écrits par le jeu de démo (<c>DemoSeeder</c>) ou la modération : préférer les méthodes métier.
/// </summary>
public sealed class Post : SocialAggregateRoot
{
    private readonly List<PostLike> _likes = new();
    private readonly List<PostComment> _comments = new();
    private readonly List<PostHashtag> _hashtags = new();

    /// <summary>EF Core et jeu de démo : une publication se crée par <see cref="Publish"/> ou <see cref="ShareAs"/>.</summary>
    public Post() { }

    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid AuthorId { get; set; }            // artisan
    public ApplicationUser Author { get; private set; } = null!;

    public string Description { get; set; } = string.Empty;

    /// <summary>Fond coloré optionnel (id de préréglage, ex. "bg1") pour les posts texte façon FB.</summary>
    public string? Background { get; set; }

    public int TradeId { get; set; }
    public Trade Trade { get; private set; } = null!;

    public int CityId { get; set; }
    public City City { get; private set; } = null!;

    public DateTime CreatedAt { get; set; }

    // Compteurs mis en cache pour l'affichage du fil.
    public int LikesCount { get; set; }
    public int CommentsCount { get; set; }
    public int SharesCount { get; private set; }

    /// <summary>Publication partagée (repartage façon Facebook), sinon null.</summary>
    public Guid? SharedPostId { get; private set; }
    public Post? SharedPost { get; private set; }

    /// <summary>Photos et vidéos, dans l'ordre d'affichage (<see cref="PostPhoto.SortOrder"/>).</summary>
    public ICollection<PostPhoto> Photos { get; private set; } = new List<PostPhoto>();
    public IReadOnlyCollection<PostLike> Likes => _likes.AsReadOnly();
    public IReadOnlyCollection<PostComment> Comments => _comments.AsReadOnly();
    public IReadOnlyCollection<PostHashtag> Hashtags => _hashtags.AsReadOnly();

    public bool IsAuthoredBy(Guid userId) => AuthorId == userId;

    /// <summary>
    /// L'artisan publie une réalisation : texte (tel que saisi), métier, ville, fond coloré optionnel
    /// et médias déjà téléversés, dans l'ordre donné. Les personnes @mentionnées seront prévenues.
    /// </summary>
    public static Post Publish(Guid authorId, string description, int tradeId, int cityId, string? background,
        IReadOnlyList<string>? photoUrls, DateTime nowUtc)
    {
        var post = new Post
        {
            Id = Guid.NewGuid(),
            AuthorId = authorId,
            Description = description,
            TradeId = tradeId,
            CityId = cityId,
            Background = background,
            CreatedAt = nowUtc
        };
        if (photoUrls is { Count: > 0 })
            for (var i = 0; i < photoUrls.Count; i++)
                post.Photos.Add(PostPhoto.Create(post.Id, photoUrls[i], i));

        post.IndexHashtags();
        post.Raise(new PostPublished(post.Id, authorId, description, nowUtc));
        return post;
    }

    /// <summary>
    /// Un artisan partage cette publication sur son fil, avec un texte facultatif (5 000 caractères au plus).
    /// Partager un partage revient à partager l'original : c'est l'original qu'on appelle ici.
    /// Le partage reprend le métier et la ville de l'original, dont le compteur de partages augmente.
    /// </summary>
    public Result<Post> ShareAs(Guid sharerId, string? text, DateTime nowUtc)
    {
        var body = (text ?? "").Trim();
        if (body.Length > SocialErrors.MaxShareTextLength) return SocialErrors.ShareTextTooLong;

        var share = new Post
        {
            Id = Guid.NewGuid(),
            AuthorId = sharerId,
            Description = body,
            TradeId = TradeId,
            CityId = CityId,
            SharedPostId = Id,
            CreatedAt = nowUtc
        };
        share.IndexHashtags();
        SharesCount++;
        share.Raise(new PostShared(share.Id, Id, AuthorId, sharerId, body, nowUtc));
        return share;
    }

    /// <summary>
    /// Relève les hashtags de la description (déjà fait par <see cref="Publish"/> et <see cref="ShareAs"/>) :
    /// à appeler seulement sur une publication créée autrement et qui n'en a pas encore.
    /// </summary>
    public void IndexHashtags()
    {
        _hashtags.Clear();
        _hashtags.AddRange(Social.Hashtags.Parse(Description).Select(h => PostHashtag.Create(Id, h)));
    }

    /// <summary>
    /// L'auteur ajoute des médias déjà téléversés, à la suite des photos existantes (qui doivent être chargées).
    /// Renvoie les nouvelles photos : leur identifiant est déjà fixé, le dépôt doit donc les déclarer comme nouvelles.
    /// </summary>
    public Result<IReadOnlyList<PostPhoto>> AddPhotos(Guid userId, IReadOnlyList<string> urls)
    {
        if (!IsAuthoredBy(userId)) return SocialErrors.NotAllowed;
        if (urls.Count == 0) return SocialErrors.NoPhotoFile;

        var start = Photos.Count;
        var added = urls.Select((url, i) => PostPhoto.Create(Id, url, start + i)).ToList();
        foreach (var photo in added) Photos.Add(photo);
        return Result.Success<IReadOnlyList<PostPhoto>>(added);
    }

    /// <summary>Seul l'auteur supprime sa publication (ses partages sont traités par le dépôt, dans la même transaction).</summary>
    public Result CheckCanDelete(Guid userId) =>
        IsAuthoredBy(userId) ? Result.Success() : Result.Failure(SocialErrors.NotAllowed);

    /// <summary>« J'aime » en bascule : ajouté s'il n'y a aucune réaction, sinon la réaction (quelle qu'elle soit) est retirée.</summary>
    public ReactionChange ToggleLike(Guid userId, PostLike? current, DateTime nowUtc) =>
        ApplyReaction(userId, current is null ? ReactionType.Like : null, current, nowUtc);

    /// <summary>Choisir une réaction ; choisir une seconde fois la même la retire.</summary>
    public Result<ReactionChange> React(Guid userId, ReactionType reaction, PostLike? current, DateTime nowUtc)
    {
        if (!Enum.IsDefined(reaction)) return SocialErrors.UnknownReaction;
        return ApplyReaction(userId, current?.Reaction == reaction ? null : reaction, current, nowUtc);
    }

    /// <summary>Retirer sa réaction (sans effet s'il n'y en a pas).</summary>
    public ReactionChange RemoveReaction(Guid userId, PostLike? current, DateTime nowUtc) =>
        ApplyReaction(userId, null, current, nowUtc);

    /// <summary>
    /// Passe la réaction de l'utilisateur à <paramref name="reaction"/> (null = aucune) : création (compteur +1,
    /// l'auteur sera prévenu), changement de type, ou retrait (compteur -1, jamais négatif).
    /// </summary>
    private ReactionChange ApplyReaction(Guid userId, ReactionType? reaction, PostLike? current, DateTime nowUtc)
    {
        if (current is not null && (current.PostId != Id || current.UserId != userId))
            throw new DomainException("Cette réaction n'est pas celle de l'utilisateur sur cette publication.");

        if (reaction is null)
        {
            if (current is null) return new ReactionChange(null, null, null);
            LikesCount = Math.Max(0, LikesCount - 1);
            return new ReactionChange(null, null, current);
        }

        if (current is null)
        {
            var like = PostLike.Create(Id, userId, reaction.Value, nowUtc);
            LikesCount++;
            Raise(new PostReacted(Id, AuthorId, userId, reaction.Value, nowUtc));
            return new ReactionChange(reaction, like, null);
        }

        current.ChangeTo(reaction.Value);
        return new ReactionChange(reaction, null, null);
    }

    /// <summary>
    /// Un utilisateur commente : texte nettoyé des espaces, non vide, 2 000 caractères au plus.
    /// Répondre à une réponse la rattache au même commentaire de départ (un seul niveau).
    /// Le commentaire est renvoyé (la collection n'est pas chargée) : le dépôt l'enregistre.
    /// </summary>
    public Result<PostComment> AddComment(Guid userId, string? body, DateTime nowUtc, PostComment? replyTo = null)
    {
        if (replyTo is not null && replyTo.PostId != Id)
            throw new DomainException("Ce commentaire n'appartient pas à cette publication.");

        var text = (body ?? "").Trim();
        if (text.Length == 0) return SocialErrors.EmptyComment;
        if (text.Length > SocialErrors.MaxCommentLength) return SocialErrors.CommentTooLong;

        var comment = PostComment.Create(Id, userId, text, replyTo?.ParentId ?? replyTo?.Id, nowUtc);
        CommentsCount++;
        Raise(new PostCommented(Id, comment.Id, AuthorId, userId, text, replyTo?.UserId, nowUtc));
        return comment;
    }

    /// <summary>
    /// Retire un commentaire de cette publication et ses réponses (<paramref name="replies"/>, toutes chargées) : permis à son auteur, à l'auteur de la publication
    /// et à la modération. Le compteur ne descend jamais sous zéro ; le dépôt supprime les lignes.
    /// </summary>
    public Result RemoveComment(PostComment comment, IReadOnlyCollection<PostComment> replies, Guid userId, bool isModerator)
    {
        if (comment.PostId != Id)
            throw new DomainException("Ce commentaire n'appartient pas à cette publication.");
        if (replies.Any(r => r.ParentId != comment.Id))
            throw new DomainException("Cette réponse n'est pas rattachée à ce commentaire.");
        if (comment.UserId != userId && AuthorId != userId && !isModerator)
            return Result.Failure(SocialErrors.NotAllowed);

        CommentsCount = Math.Max(0, CommentsCount - 1 - replies.Count);
        return Result.Success();
    }
}

/// <summary>
/// Effet d'une réaction : réaction de l'utilisateur après coup (null = aucune), ligne à ajouter ou à supprimer
/// (aucune des deux pour un simple changement de type, ou un retrait sans réaction).
/// </summary>
public sealed record ReactionChange(ReactionType? MyReaction, PostLike? Added, PostLike? Removed);
