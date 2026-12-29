namespace YedPro.Application.Social.EventHandlers;

/// <summary>Nouvelle publication : les personnes @mentionnées sont prévenues.</summary>
internal sealed class NotifyPostPublished(IUserDirectory users, ISocialDirectory directory, INotificationService notifications)
    : IPostCommitHandler<PostPublished>
{
    public async Task Handle(PostPublished e, CancellationToken ct)
    {
        var authorName = await users.GetFullNameAsync(e.AuthorId, ct);
        await MentionNotifications.NotifyAsync(directory, notifications, e.AuthorId, authorName, e.Description,
            "dans une publication", SocialLinks.Post(e.PostId), ct);
    }
}

/// <summary>Partage : l'auteur de l'original est prévenu (sauf partage de sa propre publication ou blocage), puis les mentions.</summary>
internal sealed class NotifyPostShared(IUserDirectory users, IBlockingRules blocking, ISocialDirectory directory,
    INotificationService notifications) : IPostCommitHandler<PostShared>
{
    public async Task Handle(PostShared e, CancellationToken ct)
    {
        var sharerName = await users.GetFullNameAsync(e.SharerId, ct);
        var link = SocialLinks.Post(e.ShareId);
        if (e.OriginalAuthorId != e.SharerId && !await blocking.IsBlockedEitherWayAsync(e.SharerId, e.OriginalAuthorId, ct))
            await notifications.PushAsync(e.OriginalAuthorId, NotificationType.Social,
                Loc.T("{0} a partagé votre publication", sharerName), null, link);
        await MentionNotifications.NotifyAsync(directory, notifications, e.SharerId, sharerName, e.Text,
            Loc.T("dans une publication"), link, ct);
    }
}

/// <summary>Première réaction d'un autre utilisateur : l'auteur de la publication est prévenu.</summary>
internal sealed class NotifyPostReacted(IUserDirectory users, INotificationService notifications)
    : IPostCommitHandler<PostReacted>
{
    public async Task Handle(PostReacted e, CancellationToken ct)
    {
        if (e.PostAuthorId == e.UserId) return;
        var name = await users.GetFullNameAsync(e.UserId, ct);
        await notifications.PushAsync(e.PostAuthorId, NotificationType.Social,
            Loc.T("{0} a réagi à votre publication", name), ReactionLabel(e.Reaction), SocialLinks.Post(e.PostId));
    }

    private static LocText ReactionLabel(ReactionType reaction) => reaction switch
    {
        ReactionType.Love => "J'adore",
        ReactionType.Bravo => "Bravo",
        ReactionType.Haha => "Haha",
        ReactionType.Wow => "Wouah",
        ReactionType.Sad => "Triste",
        _ => "J'aime"
    };
}

/// <summary>
/// Commentaire : l'auteur du commentaire auquel on répond est prévenu, puis l'auteur de la publication (sauf s'il
/// est mentionné : il reçoit alors la notification de mention), puis les personnes mentionnées.
/// Jamais soi-même, et une seule notification par personne.
/// </summary>
internal sealed class NotifyPostCommented(IUserDirectory users, IBlockingRules blocking, ISocialDirectory directory,
    INotificationService notifications) : IPostCommitHandler<PostCommented>
{
    public async Task Handle(PostCommented e, CancellationToken ct)
    {
        var commenterName = await users.GetFullNameAsync(e.CommenterId, ct);
        var link = SocialLinks.Post(e.PostId);
        var repliedTo = e.RepliedToUserId == e.CommenterId ? null : e.RepliedToUserId;
        if (repliedTo is { } target && !await blocking.IsBlockedEitherWayAsync(e.CommenterId, target, ct))
            await notifications.PushAsync(target, NotificationType.Social,
                Loc.T("{0} a répondu à votre commentaire", commenterName), Mentions.Excerpt(e.Body), link);
        if (e.PostAuthorId != e.CommenterId && e.PostAuthorId != repliedTo && !Mentions.Parse(e.Body).Contains(e.PostAuthorId))
            await notifications.PushAsync(e.PostAuthorId, NotificationType.Social,
                Loc.T("{0} a commenté votre publication", commenterName), Mentions.Excerpt(e.Body), link);
        await MentionNotifications.NotifyAsync(directory, notifications, e.CommenterId, commenterName, e.Body,
            Loc.T("dans un commentaire"), link, ct, alreadyNotified: repliedTo);
    }
}

/// <summary>Nouvel abonné : l'artisan est prévenu.</summary>
internal sealed class NotifyArtisanFollowed(IUserDirectory users, INotificationService notifications)
    : IPostCommitHandler<ArtisanFollowed>
{
    public async Task Handle(ArtisanFollowed e, CancellationToken ct)
    {
        var followerName = await users.GetFullNameAsync(e.FollowerId, ct);
        await notifications.PushAsync(e.ArtisanId, NotificationType.Follow,
            "Nouvel abonné", Loc.T("{0} vous suit.", followerName), SocialLinks.Artisan(e.ArtisanId));
    }
}

/// <summary>Notifications de @mention, communes aux publications, partages et commentaires.</summary>
internal static class MentionNotifications
{
    /// <summary>
    /// Prévient les personnes mentionnées dans <paramref name="text"/> (10 au plus, hors auteur, comptes existants
    /// sans blocage avec l'auteur, hors <paramref name="alreadyNotified"/>), avec un extrait lisible du texte.
    /// </summary>
    public static async Task NotifyAsync(ISocialDirectory directory, INotificationService notifications,
        Guid authorId, string? authorName, string? text, LocText where, string link, CancellationToken ct,
        Guid? alreadyNotified = null)
    {
        var mentioned = Mentions.ToNotify(text, authorId).Where(id => id != alreadyNotified).ToList();
        if (mentioned.Count == 0) return;
        var recipients = await directory.FindMentionableAsync(authorId, mentioned, ct);
        var excerpt = Mentions.Excerpt(text);
        foreach (var id in recipients)
            await notifications.PushAsync(id, NotificationType.Mention,
                Loc.T("{0} vous a mentionné {1}", authorName, where), excerpt, link);
    }
}

internal static class SocialLinks
{
    public static string Post(Guid postId) => $"/publications/{postId}";
    public static string Artisan(Guid artisanId) => $"/artisans/{artisanId}";
}
