namespace Sna3i.Application.Users;

/// <summary>Informations publiques d'un utilisateur, pour les textes de notification.</summary>
public interface IUserDirectory
{
    Task<string?> GetFullNameAsync(Guid userId, CancellationToken ct = default);
}
