using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace YedPro.Api.Controllers;

/// <summary>
/// Téléversement de photos, vidéos et sons (adaptateur de l'Api, sans cas d'utilisation) :
/// les adresses renvoyées sont ensuite passées aux commandes (publication, story, avant/après…).
/// </summary>
[ApiController]
[Route("media")]
[Authorize]
public class MediaController(FileStorageService storage) : ApiControllerBase
{
    /// <summary>Taille maximale d'un envoi (toutes pièces comprises).</summary>
    private const int MaxRequestBytes = 120 * 1024 * 1024;
    private const int MaxFilesPerUpload = 10;

    [HttpPost("upload")]
    [EnableRateLimiting(RateLimits.Uploads)]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public async Task<ActionResult<object>> Upload(List<IFormFile> files, CancellationToken ct)
    {
        if (files is null || files.Count == 0)
            return BadRequest("Aucun fichier envoyé. Utilisez le champ 'files'.");

        if (files.Count > MaxFilesPerUpload)
            return BadRequest("Maximum 10 fichiers par envoi.");

        try
        {
            var urls = await storage.SaveManyAsync(files, ct);
            return Ok(new { urls });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }
}
