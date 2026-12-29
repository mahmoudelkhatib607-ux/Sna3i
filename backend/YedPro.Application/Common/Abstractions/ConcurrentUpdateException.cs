namespace YedPro.Application.Common.Abstractions;

/// <summary>Deux personnes ont modifié le même élément au même instant : la seconde modification n'est pas enregistrée.</summary>
public sealed class ConcurrentUpdateException(Exception inner)
    : Exception("Cet élément vient d'être modifié. Rechargez la page et réessayez.", inner);
