namespace YedPro.Domain.Quotes;

/// <summary>
/// Ligne saisie par l'artisan, avant validation. Si <see cref="UnitPrice"/> est renseigné,
/// le montant vaut quantité × prix unitaire ; sinon le prix unitaire se déduit de <see cref="Amount"/>.
/// </summary>
public sealed record QuoteLineDraft(string? Label, decimal Quantity, string? Unit, decimal UnitPrice, decimal Amount);
