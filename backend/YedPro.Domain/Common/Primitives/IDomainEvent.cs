namespace YedPro.Domain.Common;

/// <summary>Fait métier qui s'est produit dans un agrégat (« devis accepté », « travaux terminés »…).</summary>
public interface IDomainEvent
{
    DateTime OccurredAt { get; }
}
