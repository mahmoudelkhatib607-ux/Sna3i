namespace YedPro.Api.Infrastructure;

/// <summary>
/// Filet de sécurité : un invariant du domaine violé (<see cref="DomainException"/>) devient une réponse 400
/// au format habituel (texte brut) au lieu d'une erreur 500, et deux modifications simultanées une réponse 409. Les autres exceptions suivent leur cours.
/// </summary>
public sealed class DomainExceptionMiddleware(RequestDelegate next, ILogger<DomainExceptionMiddleware> log)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (DomainException ex) when (!context.Response.HasStarted)
        {
            log.LogWarning(ex, "Règle du domaine violée sur {Path}", context.Request.Path);
            await WriteAsync(context, StatusCodes.Status400BadRequest, ex.Message);
        }
        catch (ConcurrentUpdateException ex) when (!context.Response.HasStarted)
        {
            log.LogInformation("Modifications simultanées sur {Path}", context.Request.Path);
            await WriteAsync(context, StatusCodes.Status409Conflict, ex.Message);
        }
    }

    private static Task WriteAsync(HttpContext context, int status, string message)
    {
        context.Response.Clear();
        context.Response.StatusCode = status;
        context.Response.ContentType = "text/plain; charset=utf-8";
        return context.Response.WriteAsync(message);
    }
}
