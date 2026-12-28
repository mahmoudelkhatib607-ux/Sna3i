namespace Sna3i.Domain.Common;

/// <summary>Nature d'une erreur métier : elle décide de la réponse HTTP dans l'Api.</summary>
public enum ErrorType
{
    /// <summary>Règle métier ou donnée invalide (400).</summary>
    Validation,
    /// <summary>Ressource introuvable (404).</summary>
    NotFound,
    /// <summary>Action interdite pour cet utilisateur (403).</summary>
    Forbidden,
    /// <summary>Conflit avec l'état actuel (409).</summary>
    Conflict,
    /// <summary>Authentification requise ou refusée (401).</summary>
    Unauthorized
}

/// <summary>
/// Erreur métier attendue (pas une exception). Le message, en français, sert de clé de traduction
/// côté Angular : il est renvoyé tel quel au client. Sans message, l'Api renvoie la réponse standard.
/// </summary>
public sealed record Error(ErrorType Type, string? Message = null)
{
    public static Error Validation(string message) => new(ErrorType.Validation, message);
    public static Error NotFound(string? message = null) => new(ErrorType.NotFound, message);
    public static Error Forbidden(string? message = null) => new(ErrorType.Forbidden, message);
    public static Error Conflict(string message) => new(ErrorType.Conflict, message);
    public static Error Unauthorized(string? message = null) => new(ErrorType.Unauthorized, message);
}
