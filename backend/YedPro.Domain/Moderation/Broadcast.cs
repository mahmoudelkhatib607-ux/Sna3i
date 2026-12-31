namespace YedPro.Domain.Moderation;

/// <summary>À qui s'adresse un message de l'administration ; un critère vide ne filtre rien.</summary>
public sealed record BroadcastAudience(string? Role, int? TradeId, string? Governorate);

/// <summary>
/// Message envoyé par l'administration à tous les utilisateurs, ou à une partie. Chacun le reçoit une fois, en notification.
/// La version arabe, facultative, va aux personnes qui utilisent l'application en arabe ou en derja.
/// </summary>
public sealed class Broadcast : AggregateRoot<Guid>
{
    public const int TitleMaxLength = 80;
    public const int BodyMaxLength = 500;

    private Broadcast() { } // EF Core

    public Guid AdminId { get; private set; }
    public ApplicationUser Admin { get; private set; } = null!;
    public string Title { get; private set; } = string.Empty;
    public string Body { get; private set; } = string.Empty;
    public string? TitleAr { get; private set; }
    public string? BodyAr { get; private set; }
    public string? Role { get; private set; }
    public int? TradeId { get; private set; }
    public Trade? Trade { get; private set; }
    public string? Governorate { get; private set; }
    /// <summary>Personnes visées au moment de l'envoi.</summary>
    public int Recipients { get; private set; }
    public DateTime CreatedAt { get; private set; }

    public BroadcastAudience Audience => new(Role, TradeId, Governorate);

    public static Result<Broadcast> Send(Guid adminId, string? title, string? body, string? titleAr, string? bodyAr,
        BroadcastAudience audience, int recipients, DateTime nowUtc)
    {
        title = Clean(title);
        body = Clean(body);
        titleAr = Clean(titleAr);
        bodyAr = Clean(bodyAr);
        if (title is null || body is null) return BroadcastErrors.TextRequired;
        if ((titleAr is null) != (bodyAr is null)) return BroadcastErrors.ArabicIncomplete;
        if (title.Length > TitleMaxLength || titleAr?.Length > TitleMaxLength || body.Length > BodyMaxLength || bodyAr?.Length > BodyMaxLength)
            return BroadcastErrors.TooLong;
        if (audience.Role is not (null or Roles.Artisan or Roles.Client)) return BroadcastErrors.UnknownAudience;
        if (audience is { TradeId: not null, Role: Roles.Client }) return BroadcastErrors.UnknownAudience;
        if (recipients == 0) return BroadcastErrors.NoRecipient;

        var broadcast = new Broadcast
        {
            Id = Guid.NewGuid(), AdminId = adminId, Title = title, Body = body, TitleAr = titleAr, BodyAr = bodyAr,
            Role = audience.Role, TradeId = audience.TradeId, Governorate = audience.Governorate, Recipients = recipients, CreatedAt = nowUtc
        };
        broadcast.Raise(new BroadcastSent(broadcast.Id, nowUtc));
        return broadcast;
    }

    public (string Title, string Body) TextFor(string? language) =>
        Langs.Normalize(language) != Langs.Fr && TitleAr is not null && BodyAr is not null ? (TitleAr, BodyAr) : (Title, Body);

    private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}

/// <summary>Un message de l'administration est enregistré : il reste à le remettre à chacun.</summary>
public sealed record BroadcastSent(Guid BroadcastId, DateTime OccurredAt) : IDomainEvent;

public static class BroadcastErrors
{
    public static readonly Error TextRequired = Error.Validation("Écrivez un titre et un message.");
    public static readonly Error ArabicIncomplete = Error.Validation("Écrivez le titre et le message en arabe, ou aucun des deux.");
    public static readonly Error TooLong = Error.Validation("Ce texte est trop long.");
    public static readonly Error UnknownAudience = Error.Validation("Destinataires inconnus.");
    public static readonly Error NoRecipient = Error.Validation("Personne ne correspond à ce choix.");
}
