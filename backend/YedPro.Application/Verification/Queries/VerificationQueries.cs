namespace YedPro.Application.Verification.Queries;

/// <summary>Où en est ma vérification : téléphone, pièces déposées, badge.</summary>
public sealed record GetMyVerificationQuery(Guid UserId) : IQuery<VerificationStatusDto>;

/// <summary>Fichier d'une pièce, lisible par son propriétaire ou un administrateur (introuvable pour les autres).</summary>
public sealed record GetVerificationFileQuery(Guid DocumentId, Guid UserId, bool IsAdmin) : IQuery<PrivateFile>;

public sealed record PrivateFile(string Path, string ContentType);
