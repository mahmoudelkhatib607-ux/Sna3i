namespace YedPro.Application.Users;

/// <summary>Dépôt des blocages entre utilisateurs et des préférences de compte (écriture).</summary>
public interface IUserBlockRepository
{
    Task<UserBlock?> GetAsync(Guid blockerId, Guid blockedId, CancellationToken ct = default);
    void Add(UserBlock block);
    void Remove(UserBlock block);

    /// <summary>Retire les abonnements entre les deux personnes, dans les deux sens.</summary>
    Task RemoveFollowsBetweenAsync(Guid a, Guid b, CancellationToken ct = default);
}

/// <summary>Préférences enregistrées sur le compte.</summary>
public interface IUserPreferences
{
    /// <summary>
    /// Langue de l'interface : mise à jour directe et immédiate (une seule valeur), sans effet si le compte n'existe plus.
    /// </summary>
    Task SetLanguageAsync(Guid userId, string language, CancellationToken ct = default);
}
