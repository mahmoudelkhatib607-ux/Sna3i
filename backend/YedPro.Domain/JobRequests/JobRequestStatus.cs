namespace YedPro.Domain.JobRequests;

/// <summary>Demande de travaux publiée par un client.</summary>
public enum JobRequestStatus
{
    Open = 0,      // ouverte : les artisans du métier peuvent répondre
    Assigned = 1,  // un devis a été accepté
    Closed = 2     // clôturée (travaux terminés ou annulée par le client)
}
