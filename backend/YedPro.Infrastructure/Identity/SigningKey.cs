using System.Security.Cryptography;
using System.Text;

namespace YedPro.Infrastructure.Identity;

/// <summary>
/// Clé qui signe les jetons de connexion. Elle n'est jamais dans le dépôt :
/// en développement, elle est créée au premier démarrage dans App_Data/jwt-key.txt (ignoré par git) ;
/// ailleurs, elle vient du réglage Jwt:Key (variable d'environnement Jwt__Key), obligatoire.
/// </summary>
public static class SigningKey
{
    private const int MinBytes = 32;

    public static string Resolve(IConfiguration config, IHostEnvironment env)
    {
        var key = config["Jwt:Key"];
        if (!string.IsNullOrWhiteSpace(key))
            return Encoding.UTF8.GetByteCount(key) >= MinBytes
                ? key
                : throw new InvalidOperationException($"Jwt:Key est trop courte : {MinBytes} caractères au minimum.");
        if (!env.IsDevelopment())
            throw new InvalidOperationException("Clé de signature absente. Définissez la variable d'environnement Jwt__Key (32 caractères aléatoires au minimum).");

        var file = Path.Combine(env.ContentRootPath, "App_Data", "jwt-key.txt");
        if (File.Exists(file) && File.ReadAllText(file).Trim() is { Length: >= MinBytes } saved) return saved;
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        var created = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        File.WriteAllText(file, created);
        return created;
    }
}
