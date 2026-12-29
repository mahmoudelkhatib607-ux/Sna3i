namespace YedPro.Domain.Social;

/// <summary>
/// Racine d'agrégat du contexte social qui ne peut pas (encore) hériter d'<see cref="AggregateRoot{TId}"/> :
/// identifiant toujours écrit par le jeu de démo (<see cref="Post"/>) ou clé composite (<see cref="Follow"/>).
/// Mêmes événements du domaine, relevés et publiés par l'unité de travail.
/// </summary>
public abstract class SocialAggregateRoot : IHasDomainEvents
{
    private readonly List<IDomainEvent> _domainEvents = new();

    protected void Raise(IDomainEvent domainEvent) => _domainEvents.Add(domainEvent);

    public IReadOnlyCollection<IDomainEvent> GetDomainEvents() => _domainEvents.AsReadOnly();

    public void ClearDomainEvents() => _domainEvents.Clear();
}
