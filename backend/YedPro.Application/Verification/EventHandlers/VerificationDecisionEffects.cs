namespace YedPro.Application.Verification.EventHandlers;

/// <summary>Décision de l'administrateur : les pièces en attente suivent, dans la même transaction.</summary>
internal sealed class ReviewPendingDocuments(IVerificationDocumentRepository documents)
    : IDomainEventHandler<ArtisanVerified>, IDomainEventHandler<ArtisanVerificationRejected>
{
    public async Task Handle(ArtisanVerified e, CancellationToken ct)
    {
        foreach (var document in await documents.GetPendingAsync(e.ArtisanId, ct)) document.Approve(e.OccurredAt);
    }

    public async Task Handle(ArtisanVerificationRejected e, CancellationToken ct)
    {
        foreach (var document in await documents.GetPendingAsync(e.ArtisanId, ct)) document.Reject(e.Note, e.OccurredAt);
    }
}

/// <summary>L'artisan est notifié de la décision (cloche, temps réel, push).</summary>
internal sealed class NotifyVerificationDecision(INotificationService notifications)
    : IPostCommitHandler<ArtisanVerified>, IPostCommitHandler<ArtisanVerificationRejected>
{
    public Task Handle(ArtisanVerified e, CancellationToken ct) =>
        notifications.PushAsync(e.ArtisanId, NotificationType.Verification,
            "Profil vérifié ✅", "Votre profil est désormais vérifié.", $"/artisans/{e.ArtisanId}");

    public Task Handle(ArtisanVerificationRejected e, CancellationToken ct) =>
        notifications.PushAsync(e.ArtisanId, NotificationType.Verification, "Vérification refusée",
            Loc.T("{0} Vous pouvez déposer de nouvelles pièces.", Loc.T(e.Note.Value)), "/verification");
}
