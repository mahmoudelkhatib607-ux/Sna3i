using System.Diagnostics;
using Microsoft.Extensions.Logging;

namespace YedPro.Application.Common.Cqrs;

/// <summary>Journalise chaque cas d'utilisation : durée, et motif en cas d'échec métier.</summary>
internal sealed class LoggingBehavior<TRequest, TResponse>(ILogger<LoggingBehavior<TRequest, TResponse>> log)
    : IPipelineBehavior<TRequest, TResponse> where TRequest : IRequest<TResponse>
{
    public async Task<Result<TResponse>> Handle(TRequest request, Func<Task<Result<TResponse>>> next, CancellationToken ct)
    {
        var watch = Stopwatch.StartNew();
        var result = await next();
        if (result.IsFailure)
            log.LogInformation("{Request} refusé en {Elapsed} ms : {ErrorType} {ErrorMessage}",
                typeof(TRequest).Name, watch.ElapsedMilliseconds, result.Error.Type, result.Error.Message);
        else
            log.LogDebug("{Request} traité en {Elapsed} ms", typeof(TRequest).Name, watch.ElapsedMilliseconds);
        return result;
    }
}

/// <summary>Refuse la demande dès la première erreur de validation des données d'entrée.</summary>
internal sealed class ValidationBehavior<TRequest, TResponse>(IEnumerable<IValidator<TRequest>> validators)
    : IPipelineBehavior<TRequest, TResponse> where TRequest : IRequest<TResponse>
{
    public Task<Result<TResponse>> Handle(TRequest request, Func<Task<Result<TResponse>>> next, CancellationToken ct)
    {
        foreach (var validator in validators)
        {
            var error = validator.Validate(request).FirstOrDefault();
            if (error is not null) return Task.FromResult<Result<TResponse>>(error);
        }
        return next();
    }
}

/// <summary>
/// Unité de travail des commandes : si le handler réussit, tout ce qu'il a modifié est enregistré
/// en une transaction (avec les réactions aux événements du domaine), puis les effets de bord partent.
/// En cas d'échec métier, rien n'est enregistré. Les requêtes (lecture) ne passent pas par ici.
/// </summary>
internal sealed class UnitOfWorkBehavior<TRequest, TResponse>(IUnitOfWork unitOfWork)
    : IPipelineBehavior<TRequest, TResponse> where TRequest : IRequest<TResponse>
{
    private static readonly bool IsCommand = typeof(TRequest).GetInterfaces()
        .Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(ICommand<>));

    public async Task<Result<TResponse>> Handle(TRequest request, Func<Task<Result<TResponse>>> next, CancellationToken ct)
    {
        if (!IsCommand) return await next();
        var result = await next();
        if (result.IsSuccess) await unitOfWork.SaveChangesAsync(ct);
        return result;
    }
}
