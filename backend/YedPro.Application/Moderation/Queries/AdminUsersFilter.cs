namespace YedPro.Application.Moderation.Queries;

/// <summary>Active : non suspendu. Warned : averti au moins une fois. Reported : au moins un signalement à traiter.</summary>
public enum AdminUserStatus { All, Active, Suspended, Warned, Reported }

/// <summary>Pending : pièces déposées, pas encore contrôlées. Featured : mis en avant en ce moment.</summary>
public enum AdminUserBadge { All, Verified, NotVerified, Pending, Featured }

public enum AdminUserContent { All, Posts, Listings, None }

/// <summary>Week : vu ces 7 derniers jours. Old : pas vu depuis 30 jours. Never : jamais connecté.</summary>
public enum AdminUserVisit { All, Week, Old, Never }

/// <summary>High : 4 et plus. Low : moins de 3. None : aucun avis.</summary>
public enum AdminUserRating { All, High, Low, None }

public enum AdminUserSort { Newest, MostActive, MostReported, BestRated, LastSeen }

/// <summary>Filtres de la liste des comptes ; ils s'ajoutent les uns aux autres. Vide : tous les comptes, du plus récent au plus ancien.</summary>
public sealed record AdminUsersFilter
{
    /// <summary>Dans le nom (sans tenir compte des accents), l'e-mail ou le téléphone.</summary>
    public string? Q { get; init; }
    /// <summary>Client : les comptes qui ne sont pas aussi artisans, comme sur le tableau de bord.</summary>
    public string? Role { get; init; }
    /// <summary>Ancien nom de <c>status=Suspended</c>.</summary>
    public bool Suspended { get; init; }
    public string? Governorate { get; init; }
    public int? CityId { get; init; }
    public int? TradeId { get; init; }
    public AdminUserStatus Status { get; init; }
    public AdminUserBadge Badge { get; init; }
    public AdminUserContent Content { get; init; }
    /// <summary>Inscrit ces N derniers jours.</summary>
    public int? Joined { get; init; }
    public AdminUserVisit Visit { get; init; }
    public AdminUserRating Rating { get; init; }
    public AdminUserSort Sort { get; init; }
}

/// <summary>Comptes correspondant aux filtres, par pages.</summary>
public sealed record GetAdminUsersQuery(AdminUsersFilter Filter, int Skip, int Take) : IQuery<AdminUsersPageDto>;
