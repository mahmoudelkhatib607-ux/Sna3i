namespace YedPro.Application.Common.Abstractions;

/// <summary>
/// Enregistre en une transaction tout ce que la commande a modifié, après avoir laissé les handlers
/// <see cref="Cqrs.IDomainEventHandler{TEvent}"/> réagir ; lance ensuite les <see cref="Cqrs.IPostCommitHandler{TEvent}"/>.
/// Appelée par le pipeline des commandes : un handler n'a pas à l'appeler lui-même.
/// </summary>
public interface IUnitOfWork
{
    Task SaveChangesAsync(CancellationToken ct = default);
}
