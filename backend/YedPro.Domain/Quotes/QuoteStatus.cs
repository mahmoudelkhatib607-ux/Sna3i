namespace YedPro.Domain.Quotes;

/// <summary>Cycle de vie d'un devis.</summary>
public enum QuoteStatus
{
    Pending = 0,  // en attente
    Accepted = 1, // accepté
    Rejected = 2, // refusé
    InProgress = 3, // travaux en cours
    Completed = 4,  // travaux terminés (ouvre l'avis vérifié)
    Cancelled = 5   // retiré par l'artisan avant la réponse du client
}
