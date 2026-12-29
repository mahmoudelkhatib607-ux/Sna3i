using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace YedPro.Api.Controllers;

/// <summary>Serveur WebRTC donné au navigateur (format RTCIceServer).</summary>
public record IceServerDto(string[] Urls, string? Username, string? Credential);

/// <summary>
/// Relais d'appel (serveur TURN), réglages Calls:Turn. Il porte le son et l'image quand les deux appareils ne peuvent
/// pas se joindre directement (4G, réseau d'entreprise). Sans réglage, seuls les appels directs passent.
/// </summary>
[ApiController]
public class CallsController(IConfiguration config) : ApiControllerBase
{
    /// <summary>GET /calls/ice-servers — relais et ses identifiants, réservés aux personnes connectées (le trafic est limité).</summary>
    [Authorize]
    [HttpGet("calls/ice-servers")]
    [ResponseCache(NoStore = true)]
    public ActionResult<IReadOnlyList<IceServerDto>> IceServers()
    {
        var turn = config.GetSection("Calls:Turn");
        var urls = (turn.GetSection("Urls").Get<string[]>() ?? []).Where(u => !string.IsNullOrWhiteSpace(u)).ToArray();
        return urls.Length == 0 ? Array.Empty<IceServerDto>() : new[] { new IceServerDto(urls, turn["Username"], turn["Credential"]) };
    }
}
