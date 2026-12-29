namespace YedPro.Domain.Common;

/// <summary>Agrégat qui enregistre des événements du domaine (publiés par l'unité de travail).</summary>
public interface IHasDomainEvents
{
    IReadOnlyCollection<IDomainEvent> GetDomainEvents();
    void ClearDomainEvents();
}

/// <summary>
/// Racine d'agrégat : seule porte d'entrée pour modifier l'agrégat, garante de ses invariants.
/// Les changements notables sont signalés par des événements du domaine (<see cref="Raise"/>),
/// publiés après l'enregistrement par l'unité de travail.
/// Les événements sont exposés par des méthodes (et non une propriété) : EF Core ne les voit pas.
/// </summary>
public abstract class AggregateRoot<TId> : Entity<TId>, IHasDomainEvents where TId : notnull
{
    private readonly List<IDomainEvent> _domainEvents = new();

    protected void Raise(IDomainEvent domainEvent) => _domainEvents.Add(domainEvent);

    public IReadOnlyCollection<IDomainEvent> GetDomainEvents() => _domainEvents.AsReadOnly();

    public void ClearDomainEvents() => _domainEvents.Clear();
}
