using Microsoft.AspNetCore.Mvc;

namespace YedPro.Api.Controllers;

/// <summary>
/// Contrôleur mince : il traduit la requête HTTP en commande ou requête, l'envoie au dispatcher
/// et traduit le <see cref="Result"/> en réponse HTTP. Les erreurs gardent le format attendu par le front :
/// texte brut (clé de traduction) quand il y a un message, réponse standard sinon.
/// </summary>
public abstract class ApiControllerBase : ControllerBase
{
    private IDispatcher? _dispatcher;

    protected IDispatcher Dispatcher => _dispatcher ??= HttpContext.RequestServices.GetRequiredService<IDispatcher>();

    protected Guid CurrentUserId => User.GetUserId();

    /// <summary>200 avec la valeur, ou l'erreur traduite en HTTP.</summary>
    protected async Task<ActionResult<T>> Send<T>(IRequest<T> request)
    {
        var result = await Dispatcher.Send(request, TokenFor(request));
        return result.IsSuccess ? Ok(result.Value) : ToActionResult(result.Error);
    }

    /// <summary>204 si la commande réussit, ou l'erreur traduite en HTTP.</summary>
    protected async Task<IActionResult> SendNoContent(IRequest<Unit> request)
    {
        var result = await Dispatcher.Send(request, TokenFor(request));
        return result.IsSuccess ? NoContent() : ToActionResult(result.Error);
    }

    protected ActionResult ToActionResult(Error error) => error.Type switch
    {
        ErrorType.NotFound => error.Message is null ? NotFound() : NotFound(error.Message),
        ErrorType.Forbidden => error.Message is null ? Forbid() : StatusCode(StatusCodes.Status403Forbidden, error.Message),
        ErrorType.Unauthorized => error.Message is null ? Unauthorized() : Unauthorized(error.Message),
        ErrorType.Conflict => Conflict(error.Message),
        ErrorType.TooManyRequests => StatusCode(StatusCodes.Status429TooManyRequests, error.Message),
        _ => error.Details is { } messages ? BadRequest(messages) : BadRequest(error.Message)
    };

    /// <summary>
    /// Une lecture s'arrête si le navigateur abandonne ; une commande engagée va au bout
    /// (enregistrement, temps réel, notifications) même si la connexion se coupe.
    /// </summary>
    private CancellationToken TokenFor<T>(IRequest<T> request) =>
        request is IQuery<T> ? HttpContext.RequestAborted : CancellationToken.None;
}
