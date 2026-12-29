namespace YedPro.Application.Common.Cqrs;

/// <summary>
/// Réaction à un événement du domaine dans la même transaction, avant l'enregistrement
/// (ex. attribuer la demande de travaux quand le devis est accepté) : tout est enregistré ensemble.
/// </summary>
public interface IDomainEventHandler<in TEvent> where TEvent : IDomainEvent
{
    Task Handle(TEvent domainEvent, CancellationToken ct);
}

/// <summary>
/// Effet de bord après l'enregistrement réussi : temps réel, notifications, push.
/// Une erreur ici est journalisée sans annuler l'opération, déjà enregistrée.
/// </summary>
public interface IPostCommitHandler<in TEvent> where TEvent : IDomainEvent
{
    Task Handle(TEvent domainEvent, CancellationToken ct);
}

public interface IDomainEventDispatcher
{
    Task DispatchInTransactionAsync(IDomainEvent domainEvent, CancellationToken ct);
    Task DispatchAfterCommitAsync(IDomainEvent domainEvent, CancellationToken ct);
}
