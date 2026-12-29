namespace YedPro.Application.Verification;

/// <summary>Dépôt des pièces justificatives (écriture).</summary>
public interface IVerificationDocumentRepository
{
    Task<VerificationDocument?> GetAsync(Guid id, CancellationToken ct = default);
    Task<int> CountAsync(Guid userId, CancellationToken ct = default);

    /// <summary>Pièces de ce type non validées : une nouvelle pièce les remplace.</summary>
    Task<IReadOnlyList<VerificationDocument>> GetReplaceableAsync(Guid userId, DocumentType type, CancellationToken ct = default);

    /// <summary>Pièces en attente de la décision d'un administrateur.</summary>
    Task<IReadOnlyList<VerificationDocument>> GetPendingAsync(Guid userId, CancellationToken ct = default);

    void Add(VerificationDocument document);
    void Remove(VerificationDocument document);
}

/// <summary>Fichiers privés des pièces : hors du dossier public, jamais servis en statique.</summary>
public interface IPrivateDocumentStore
{
    /// <summary>Enregistre le fichier sous un nom aléatoire et renvoie ce nom.</summary>
    Task<string> SaveAsync(Stream content, string extension, CancellationToken ct = default);

    /// <summary>Supprime le fichier (sans erreur s'il est déjà absent).</summary>
    void Delete(string storedName);

    /// <summary>Chemin complet du fichier, ou null s'il n'existe plus.</summary>
    string? FindPath(string storedName);
}

/// <summary>Limites de la vérification par SMS : un envoi par minute, 5 essais par code.</summary>
public interface IPhoneCodeThrottle
{
    /// <summary>Attente restante avant un nouvel envoi ; null si l'envoi est possible.</summary>
    TimeSpan? RemainingDelay(Guid userId, DateTime nowUtc);

    /// <summary>Un code vient d'être envoyé : le délai repart et les essais sont remis à zéro.</summary>
    void RecordSent(Guid userId, DateTime nowUtc);

    /// <summary>Compte un essai ; faux si le nombre maximal est dépassé.</summary>
    bool TryUseAttempt(Guid userId);

    void Clear(Guid userId);
}
