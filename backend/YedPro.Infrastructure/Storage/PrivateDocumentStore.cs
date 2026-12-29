namespace YedPro.Infrastructure.Storage;

/// <summary>Pièces justificatives dans App_Data/private-docs, hors de wwwroot.</summary>
internal sealed class PrivateDocumentStore(IWebHostEnvironment env) : IPrivateDocumentStore
{
    private readonly string _root = Path.Combine(env.ContentRootPath, "App_Data", "private-docs");

    public async Task<string> SaveAsync(Stream content, string extension, CancellationToken ct = default)
    {
        Directory.CreateDirectory(_root);
        var stored = $"{Guid.NewGuid():N}{extension}";
        await using var file = File.Create(Path.Combine(_root, stored));
        await content.CopyToAsync(file, ct);
        return stored;
    }

    public void Delete(string storedName)
    {
        try { File.Delete(Path.Combine(_root, Path.GetFileName(storedName))); } catch { /* déjà absent */ }
    }

    public string? FindPath(string storedName)
    {
        var path = Path.Combine(_root, Path.GetFileName(storedName));
        return File.Exists(path) ? path : null;
    }
}
