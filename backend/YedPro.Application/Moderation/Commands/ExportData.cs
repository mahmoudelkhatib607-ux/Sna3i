using YedPro.Application.Moderation.Queries;

namespace YedPro.Application.Moderation.Commands;

/// <summary>Fichier Excel prêt à télécharger.</summary>
public sealed record ExportFile(string Name, byte[] Content);

public enum ExportKind { Users, Quotes, Listings }

/// <summary>
/// Fichier Excel des comptes, des devis ou des annonces. C'est une commande : chaque export (données personnelles) est noté
/// dans l'historique. <paramref name="Filter"/> : filtres de la liste des comptes, pour cet export seulement.
/// </summary>
public sealed record ExportDataCommand(Guid AdminId, ExportKind Kind, AdminUsersFilter Filter) : ICommand<ExportFile>;
