namespace YedPro.Domain.Common;

/// <summary>
/// Invariant du domaine violé par un appel incorrect (erreur de programmation, pas un cas métier attendu :
/// ceux-là renvoient un <see cref="Result"/>). L'Api la traduit en réponse 400.
/// </summary>
public sealed class DomainException(string message) : Exception(message);
