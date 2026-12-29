namespace YedPro.Application.Common.Cqrs;

/// <summary>Demande traitée par un seul handler, qui renvoie un <see cref="Result{T}"/>.</summary>
public interface IRequest<TResponse>;

/// <summary>Commande : modifie l'état (enregistrée par l'unité de travail en fin de traitement).</summary>
public interface ICommand<TResponse> : IRequest<TResponse>;

/// <summary>Commande sans valeur de retour.</summary>
public interface ICommand : ICommand<Unit>;

/// <summary>Requête : lecture seule, ne modifie rien.</summary>
public interface IQuery<TResponse> : IRequest<TResponse>;

/// <summary>Absence de valeur (réponse d'une commande sans retour).</summary>
public readonly record struct Unit
{
    public static readonly Unit Value = default;
}
