namespace YedPro.Api.Infrastructure;

/// <summary>
/// Filet de sécurité : un invariant du domaine violé (<see cref="DomainException"/>) devient une réponse 400
/// au format habituel (texte brut) au lieu d'une erreur 500. Les autres exceptions suivent leur cours.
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
            context.Response.Clear();
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            context.Response.ContentType = "text/plain; charset=utf-8";
            await context.Response.WriteAsync(ex.Message);
        }
    }
}
