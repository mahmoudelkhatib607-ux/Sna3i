namespace YedPro.Application.Common.Cqrs;

public interface IRequestHandler<in TRequest, TResponse> where TRequest : IRequest<TResponse>
{
    Task<Result<TResponse>> Handle(TRequest request, CancellationToken ct);
}

/// <summary>Cas d'utilisation qui modifie l'état, à travers les agrégats et leurs dépôts.</summary>
public interface ICommandHandler<in TCommand, TResponse> : IRequestHandler<TCommand, TResponse>
    where TCommand : ICommand<TResponse>;

public interface ICommandHandler<in TCommand> : ICommandHandler<TCommand, Unit> where TCommand : ICommand<Unit>;

/// <summary>Lecture : projection directe vers les DTO (implémentée côté infrastructure).</summary>
public interface IQueryHandler<in TQuery, TResponse> : IRequestHandler<TQuery, TResponse>
    where TQuery : IQuery<TResponse>;

/// <summary>Étape du pipeline autour de chaque handler (journal, validation, unité de travail…).</summary>
public interface IPipelineBehavior<in TRequest, TResponse> where TRequest : IRequest<TResponse>
{
    Task<Result<TResponse>> Handle(TRequest request, Func<Task<Result<TResponse>>> next, CancellationToken ct);
}

/// <summary>
/// Validation des données d'entrée, sans accès à la base (les règles qui dépendent de l'état
/// appartiennent au domaine). Exécutée avant le handler ; la première erreur est renvoyée.
/// </summary>
public interface IValidator<in TRequest>
{
    IEnumerable<Error> Validate(TRequest request);
}

public static class ResultExtensions
{
    /// <summary>Résultat d'une méthode métier → réponse d'une commande sans valeur.</summary>
    public static Result<Unit> ToUnit(this Result result) =>
        result.IsSuccess ? Unit.Value : result.Error;
}
