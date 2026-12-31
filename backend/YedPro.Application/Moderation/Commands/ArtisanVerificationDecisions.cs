using YedPro.Application.Artisans;

namespace YedPro.Application.Moderation.Commands;

/// <summary>L'administrateur attribue le badge « vérifié » (les pièces en attente sont validées).</summary>
public sealed record VerifyArtisanCommand(Guid AdminId, Guid ArtisanId) : ICommand;

/// <summary>L'administrateur refuse la vérification : pièces en attente refusées, motif notifié à l'artisan.</summary>
public sealed record RejectArtisanVerificationCommand(Guid AdminId, Guid ArtisanId, string? Note) : ICommand;

// Les pièces et la notification suivent par les événements du profil (Verification/EventHandlers).
internal sealed class VerifyArtisanHandler(IArtisanProfileRepository artisans, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<VerifyArtisanCommand>
{
    public async Task<Result<Unit>> Handle(VerifyArtisanCommand cmd, CancellationToken ct)
    {
        var profile = await artisans.GetAsync(cmd.ArtisanId, ct);
        if (profile is null) return Error.NotFound();
        if (!profile.IsVerified)
            await journal.WriteAsync(cmd.AdminId, AdminActionKind.ArtisanVerified, cmd.ArtisanId, null, null, ct);
        profile.Verify(clock.GetUtcNow().UtcDateTime);
        return Unit.Value;
    }
}

internal sealed class RejectArtisanVerificationHandler(IArtisanProfileRepository artisans, IAdminJournal journal, TimeProvider clock)
    : ICommandHandler<RejectArtisanVerificationCommand>
{
    public async Task<Result<Unit>> Handle(RejectArtisanVerificationCommand cmd, CancellationToken ct)
    {
        var profile = await artisans.GetAsync(cmd.ArtisanId, ct);
        if (profile is null) return Error.NotFound();
        var note = VerificationRejectionNote.From(cmd.Note);
        await journal.WriteAsync(cmd.AdminId, AdminActionKind.VerificationRejected, cmd.ArtisanId, null, note.Value, ct);
        profile.RejectVerification(note, clock.GetUtcNow().UtcDateTime);
        return Unit.Value;
    }
}
