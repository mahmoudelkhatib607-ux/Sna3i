using System.Reflection;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace YedPro.Application;

public static class DependencyInjection
{
    /// <summary>
    /// Dispatcher, pipeline (journal → validation → insultes refusées → unité de travail) et tous les handlers de cette couche,
    /// trouvés par analyse de l'assembly : ajouter un cas d'utilisation ne demande aucun enregistrement.
    /// </summary>
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<IDispatcher, Dispatcher>();
        services.AddScoped<IDomainEventDispatcher, DomainEventDispatcher>();

        // L'ordre d'enregistrement est l'ordre du pipeline (le premier est le plus extérieur).
        services.AddScoped(typeof(IPipelineBehavior<,>), typeof(LoggingBehavior<,>));
        services.AddScoped(typeof(IPipelineBehavior<,>), typeof(ValidationBehavior<,>));
        services.AddScoped(typeof(IPipelineBehavior<,>), typeof(Moderation.RefuseInsultsBehavior<,>));
        services.AddScoped(typeof(IPipelineBehavior<,>), typeof(UnitOfWorkBehavior<,>));

        return services.AddHandlersFromAssembly(typeof(DependencyInjection).Assembly);
    }

    private static readonly Type[] HandlerInterfaces =
    [
        typeof(IRequestHandler<,>), typeof(IDomainEventHandler<>), typeof(IPostCommitHandler<>), typeof(IValidator<>)
    ];

    /// <summary>
    /// Enregistre (durée de vie : la requête HTTP) chaque classe concrète de l'assembly qui implémente
    /// un handler de commande, de requête, d'événement ou un validateur.
    /// </summary>
    public static IServiceCollection AddHandlersFromAssembly(this IServiceCollection services, Assembly assembly)
    {
        foreach (var type in assembly.GetTypes().Where(t => t is { IsClass: true, IsAbstract: false, IsGenericTypeDefinition: false }))
        {
            foreach (var contract in type.GetInterfaces()
                         .Where(i => i.IsGenericType && HandlerInterfaces.Contains(i.GetGenericTypeDefinition())))
            {
                services.TryAddEnumerable(ServiceDescriptor.Scoped(contract, type));
            }
        }
        return services;
    }
}
