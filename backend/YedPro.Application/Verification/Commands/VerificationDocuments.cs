namespace YedPro.Application.Verification.Commands;

/// <summary>Dépôt d'une pièce justificative ; elle remplace celles du même type non validées.</summary>
/// <param name="Content">Contenu du fichier (flux repositionnable), fermé par l'appelant.</param>
public sealed record SubmitVerificationDocumentCommand(Guid UserId, DocumentType Type, string FileName, long Size, Stream Content)
    : ICommand<VerificationDocumentDto>;

/// <summary>Le propriétaire retire une pièce non validée.</summary>
public sealed record RemoveVerificationDocumentCommand(Guid UserId, Guid DocumentId) : ICommand;

internal sealed class SubmitVerificationDocumentHandler(IVerificationDocumentRepository documents, IPrivateDocumentStore files,
    TimeProvider clock) : ICommandHandler<SubmitVerificationDocumentCommand, VerificationDocumentDto>
{
    public async Task<Result<VerificationDocumentDto>> Handle(SubmitVerificationDocumentCommand cmd, CancellationToken ct)
    {
        var header = new byte[DocumentFormat.HeaderLength];
        var read = await cmd.Content.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
        cmd.Content.Position = 0;

        var format = VerificationDocument.CheckFile(cmd.Type, cmd.Size, header.AsSpan(0, read));
        if (format.IsFailure) return format.Error;

        var replaced = await documents.GetReplaceableAsync(cmd.UserId, cmd.Type, ct);
        var quota = VerificationDocument.CheckQuota(await documents.CountAsync(cmd.UserId, ct), replaced.Count);
        if (quota.IsFailure) return quota.Error;

        var storedName = await files.SaveAsync(cmd.Content, format.Value.Extension, ct);
        foreach (var previous in replaced)
        {
            files.Delete(previous.StoredName);
            documents.Remove(previous);
        }

        var document = VerificationDocument.Submit(cmd.UserId, cmd.Type, storedName, cmd.FileName, format.Value, cmd.Size,
            clock.GetUtcNow().UtcDateTime);
        documents.Add(document);
        return new VerificationDocumentDto(document.Id, document.Type, document.Status, document.OriginalName,
            document.ContentType, document.Size, document.UploadedAt, document.ReviewNote);
    }
}

internal sealed class RemoveVerificationDocumentHandler(IVerificationDocumentRepository documents, IPrivateDocumentStore files)
    : ICommandHandler<RemoveVerificationDocumentCommand>
{
    public async Task<Result<Unit>> Handle(RemoveVerificationDocumentCommand cmd, CancellationToken ct)
    {
        var document = await documents.GetAsync(cmd.DocumentId, ct);
        if (document is null || document.UserId != cmd.UserId) return VerificationErrors.NotFound;
        var allowed = document.CheckRemoval();
        if (allowed.IsFailure) return allowed.Error;

        files.Delete(document.StoredName);
        documents.Remove(document);
        return Unit.Value;
    }
}
