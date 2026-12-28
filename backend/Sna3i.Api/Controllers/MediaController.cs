using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sna3i.Api.Services;

namespace Sna3i.Api.Controllers;

[ApiController]
[Route("media")]
[Authorize]
public class MediaController : ControllerBase
{
    private readonly FileStorageService _files;

    public MediaController(FileStorageService files) => _files = files;

    [HttpPost("upload")]
    [RequestSizeLimit(120 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 120 * 1024 * 1024)]
    public async Task<ActionResult<object>> Upload(List<IFormFile> files, CancellationToken ct)
    {
        if (files is null || files.Count == 0)
            return BadRequest("Aucun fichier envoyé. Utilisez le champ 'files'.");

        if (files.Count > 10)
            return BadRequest("Maximum 10 fichiers par envoi.");

        try
        {
            var urls = await _files.SaveManyAsync(files, ct);
            return Ok(new { urls });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }
}
