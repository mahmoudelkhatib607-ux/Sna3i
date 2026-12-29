using System.Collections.Concurrent;
using Microsoft.Extensions.DependencyInjection;

namespace YedPro.Application.Common.Cqrs;

/// <summary>Point d'entrée unique des cas d'utilisation : contrôleurs et hubs envoient commandes et requêtes ici.</summary>
public interface IDispatcher
{
    Task<Result<TResponse>> Send<TResponse>(IRequest<TResponse> request, CancellationToken ct = default);
}

/// <summary>
/// Trouve le handler de la demande et l'exécute à travers les behaviors enregistrés
/// (le premier enregistré est le plus extérieur). Le type concret de chaque demande est résolu une fois, puis mis en cache.
/// </summary>
internal sealed class Dispatcher(IServiceProvider services) : IDispatcher
{
    private static readonly ConcurrentDictionary<Type, object> Pipelines = new();

    public Task<Result<TResponse>> Send<TResponse>(IRequest<TResponse> request, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var pipeline = (RequestPipeline<TResponse>)Pipelines.GetOrAdd(request.GetType(), static (type, response) =>
            Activator.CreateInstance(typeof(RequestPipeline<,>).MakeGenericType(type, response))!, typeof(TResponse));
        return pipeline.Run(request, services, ct);
    }
}

internal abstract class RequestPipeline<TResponse>
{
    public abstract Task<Result<TResponse>> Run(IRequest<TResponse> request, IServiceProvider services, CancellationToken ct);
}

internal sealed class RequestPipeline<TRequest, TResponse> : RequestPipeline<TResponse> where TRequest : IRequest<TResponse>
{
    public override Task<Result<TResponse>> Run(IRequest<TResponse> request, IServiceProvider services, CancellationToken ct)
    {
        var typed = (TRequest)request;
        var handler = services.GetRequiredService<IRequestHandler<TRequest, TResponse>>();
        Func<Task<Result<TResponse>>> next = () => handler.Handle(typed, ct);
        foreach (var behavior in services.GetServices<IPipelineBehavior<TRequest, TResponse>>().Reverse())
        {
            var inner = next;
            next = () => behavior.Handle(typed, inner, ct);
        }
        return next();
    }
}

/// <summary>Distribue un événement à tous ses handlers (même transaction, puis après enregistrement).</summary>
internal sealed class DomainEventDispatcher(IServiceProvider services) : IDomainEventDispatcher
{
    private static readonly ConcurrentDictionary<Type, EventFanOut> FanOuts = new();

    public Task DispatchInTransactionAsync(IDomainEvent domainEvent, CancellationToken ct) =>
        For(domainEvent).InTransaction(domainEvent, services, ct);

    public Task DispatchAfterCommitAsync(IDomainEvent domainEvent, CancellationToken ct) =>
        For(domainEvent).AfterCommit(domainEvent, services, ct);

    private static EventFanOut For(IDomainEvent e) => FanOuts.GetOrAdd(e.GetType(), static type =>
        (EventFanOut)Activator.CreateInstance(typeof(EventFanOut<>).MakeGenericType(type))!);
}

internal abstract class EventFanOut
{
    public abstract Task InTransaction(IDomainEvent e, IServiceProvider services, CancellationToken ct);
    public abstract Task AfterCommit(IDomainEvent e, IServiceProvider services, CancellationToken ct);
}

internal sealed class EventFanOut<TEvent> : EventFanOut where TEvent : IDomainEvent
{
    public override async Task InTransaction(IDomainEvent e, IServiceProvider services, CancellationToken ct)
    {
        foreach (var handler in services.GetServices<IDomainEventHandler<TEvent>>())
            await handler.Handle((TEvent)e, ct);
    }

    public override async Task AfterCommit(IDomainEvent e, IServiceProvider services, CancellationToken ct)
    {
        foreach (var handler in services.GetServices<IPostCommitHandler<TEvent>>())
            await handler.Handle((TEvent)e, ct);
    }
}
