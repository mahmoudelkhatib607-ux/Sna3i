namespace YedPro.Application.Users.Commands;

/// <summary>Langue de l'interface (fr, ar, aeb), utilisée pour les notifications produites par le serveur.</summary>
public sealed record SetLanguageCommand(Guid UserId, string Language) : ICommand;

internal sealed class SetLanguageHandler(IUserPreferences preferences) : ICommandHandler<SetLanguageCommand>
{
    public async Task<Result<Unit>> Handle(SetLanguageCommand cmd, CancellationToken ct)
    {
        if (!Langs.All.Contains(cmd.Language)) return AccountErrors.UnsupportedLanguage;
        await preferences.SetLanguageAsync(cmd.UserId, cmd.Language, ct);
        return Unit.Value;
    }
}
