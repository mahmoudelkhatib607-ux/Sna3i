using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace YedPro.Infrastructure.Persistence;

/// <summary>
/// Unité de travail EF Core :
/// 1. relève les événements des agrégats suivis et les passe aux handlers de la même transaction
///    (qui peuvent en lever d'autres, traités au tour suivant) ;
/// 2. enregistre tout en un seul SaveChanges (transaction SQL) ;
/// 3. lance les effets de bord (temps réel, notifications) ; leurs erreurs sont journalisées.
/// </summary>
internal sealed class UnitOfWork(AppDbContext db, IDomainEventDispatcher events, ILogger<UnitOfWork> log) : IUnitOfWork
{
    private const int MaxRounds = 10;

    public async Task SaveChangesAsync(CancellationToken ct = default)
    {
        var raised = new List<IDomainEvent>();
        for (var round = 0; ; round++)
        {
            var pending = TakeDomainEvents();
            if (pending.Count == 0) break;
            if (round == MaxRounds)
                throw new InvalidOperationException("Les événements du domaine se déclenchent en boucle.");
            foreach (var domainEvent in pending)
                await events.DispatchInTransactionAsync(domainEvent, ct);
            raised.AddRange(pending);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            throw new ConcurrentUpdateException(ex);
        }

        foreach (var domainEvent in raised)
        {
            try
            {
                await events.DispatchAfterCommitAsync(domainEvent, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Effet de bord de {Event} en échec (l'opération est déjà enregistrée).", domainEvent.GetType().Name);
            }
        }
    }

    private List<IDomainEvent> TakeDomainEvents()
    {
        var aggregates = db.ChangeTracker.Entries<IHasDomainEvents>()
            .Select(e => e.Entity)
            .Where(a => a.GetDomainEvents().Count > 0)
            .ToList();
        var pending = aggregates.SelectMany(a => a.GetDomainEvents()).ToList();
        aggregates.ForEach(a => a.ClearDomainEvents());
        return pending;
    }
}
