namespace Sna3i.Api.Models;

/// <summary>Ligne d'un devis : quantité × prix unitaire HT = montant.</summary>
public class QuoteLine
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid QuoteId { get; set; }
    public Quote Quote { get; set; } = null!;
    public string Label { get; set; } = string.Empty;   // "Fabrication (3,2 m)"
    public decimal Quantity { get; set; } = 1;
    public string? Unit { get; set; }                   // u, m², ml, h, forfait
    public decimal UnitPrice { get; set; }
    public decimal Amount { get; set; }                 // montant HT de la ligne
    public int SortOrder { get; set; }
}
